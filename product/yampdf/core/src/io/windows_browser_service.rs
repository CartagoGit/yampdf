//! Own the Windows browser before its first instruction and for its entire lifetime.

use std::{
    ffi::{c_void, OsStr},
    fs::{File, OpenOptions},
    io::{self, Read},
    mem::{size_of, size_of_val},
    os::windows::{
        ffi::OsStrExt,
        io::{AsRawHandle, FromRawHandle, OwnedHandle},
        process::ExitStatusExt,
    },
    path::Path,
    process::ExitStatus,
    ptr::{null, null_mut},
    time::{Duration, Instant},
};

use windows_sys::Win32::{
    Foundation::{
        SetHandleInformation, ERROR_BROKEN_PIPE, ERROR_INSUFFICIENT_BUFFER, HANDLE,
        HANDLE_FLAG_INHERIT, WAIT_OBJECT_0, WAIT_TIMEOUT,
    },
    Security::SECURITY_ATTRIBUTES,
    System::{
        JobObjects::{
            CreateJobObjectW, JobObjectBasicAccountingInformation, JobObjectExtendedLimitInformation,
            QueryInformationJobObject, SetInformationJobObject, TerminateJobObject,
            JOBOBJECT_BASIC_ACCOUNTING_INFORMATION, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
            JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
        },
        Pipes::{CreatePipe, PeekNamedPipe},
        Threading::{
            CreateProcessW, DeleteProcThreadAttributeList, GetExitCodeProcess,
            InitializeProcThreadAttributeList, UpdateProcThreadAttribute, WaitForSingleObject,
            CREATE_NO_WINDOW, EXTENDED_STARTUPINFO_PRESENT, LPPROC_THREAD_ATTRIBUTE_LIST,
            PROCESS_INFORMATION, PROC_THREAD_ATTRIBUTE_HANDLE_LIST, PROC_THREAD_ATTRIBUTE_JOB_LIST,
            STARTF_USESTDHANDLES, STARTUPINFOEXW,
        },
    },
};

const CLEANUP_TIMEOUT: Duration = Duration::from_secs(5);

pub(crate) struct BrowserChild {
    // The job is never inherited. Closing the worker also closes this handle.
    job: OwnedHandle,
    process: OwnedHandle,
    pid: u32,
    pub(crate) stdout: Option<File>,
    pub(crate) stderr: Option<File>,
}

impl BrowserChild {
    pub(crate) fn spawn(program: &Path, args: &[&OsStr], capture_stdout: bool) -> io::Result<Self> {
        let job = private_job()?;
        let (stderr, error_writer) = pipe()?;
        let null_io = OpenOptions::new().read(true).write(true).open("NUL")?;
        let null_handle = null_io.as_raw_handle();
        win32(unsafe { SetHandleInformation(null_handle, HANDLE_FLAG_INHERIT, HANDLE_FLAG_INHERIT) })?;
        let (stdout, output_writer) = if capture_stdout {
            let (read, write) = pipe()?;
            (Some(read), Some(write))
        } else {
            (None, None)
        };
        let output = output_writer.as_ref().map_or(null_handle, AsRawHandle::as_raw_handle);
        let error = error_writer.as_raw_handle();
        let inherited = [null_handle, error, output];
        let handles = if capture_stdout { &inherited[..] } else { &inherited[..2] };
        let membership = [job.as_raw_handle()];
        let list = AttributeList::new()?;
        list.add(PROC_THREAD_ATTRIBUTE_JOB_LIST, &membership)?;
        list.add(PROC_THREAD_ATTRIBUTE_HANDLE_LIST, handles)?;

        let mut startup = STARTUPINFOEXW::default();
        startup.StartupInfo.cb = size_of::<STARTUPINFOEXW>() as u32;
        startup.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
        startup.StartupInfo.hStdInput = null_handle;
        startup.StartupInfo.hStdOutput = output;
        startup.StartupInfo.hStdError = error;
        startup.lpAttributeList = list.ptr;

        let application = wide(program.as_os_str())?;
        let mut command = command_line(program.as_os_str(), args)?;
        let mut child = PROCESS_INFORMATION::default();
        // Both attribute arrays, their handles and the aligned list stay alive
        // through CreateProcessW. A refused assignment creates no live child.
        win32(unsafe {
            CreateProcessW(
                application.as_ptr(), command.as_mut_ptr(), null(), null(), 1,
                EXTENDED_STARTUPINFO_PRESENT | CREATE_NO_WINDOW, null(), null(),
                &startup.StartupInfo, &mut child,
            )
        })?;
        // A successful creation returns two owned kernel handles.
        let process = unsafe { OwnedHandle::from_raw_handle(child.hProcess) };
        let _thread = unsafe { OwnedHandle::from_raw_handle(child.hThread) };
        // Close the parent's writer ends before returning the readable pipes.
        drop(output_writer);
        drop(error_writer);
        drop(null_io);
        Ok(Self { job, process, pid: child.dwProcessId, stdout, stderr: Some(stderr) })
    }

    pub(crate) fn id(&self) -> u32 {
        self.pid
    }

    pub(crate) fn try_wait(&mut self) -> io::Result<Option<ExitStatus>> {
        match unsafe { WaitForSingleObject(self.process.as_raw_handle(), 0) } {
            WAIT_OBJECT_0 => {
                let mut code = 0;
                win32(unsafe { GetExitCodeProcess(self.process.as_raw_handle(), &mut code) })?;
                Ok(Some(ExitStatus::from_raw(code)))
            }
            WAIT_TIMEOUT => Ok(None),
            _ => Err(io::Error::last_os_error()),
        }
    }

    pub(crate) fn kill(&mut self) -> io::Result<()> {
        win32(unsafe { TerminateJobObject(self.job.as_raw_handle(), 1) })
    }

    pub(crate) fn wait(&mut self) -> io::Result<ExitStatus> {
        let deadline = Instant::now() + CLEANUP_TIMEOUT;
        loop {
            if let Some(status) = self.try_wait()? {
                if active_processes(&self.job)? == 0 {
                    return Ok(status);
                }
            }
            if Instant::now() >= deadline {
                return Err(io::Error::new(io::ErrorKind::TimedOut, "browser job is still active"));
            }
            std::thread::sleep(Duration::from_millis(5));
        }
    }
}

fn private_job() -> io::Result<OwnedHandle> {
    let raw = unsafe { CreateJobObjectW(null(), null()) };
    if raw.is_null() {
        return Err(io::Error::last_os_error());
    }
    let job = unsafe { OwnedHandle::from_raw_handle(raw) };
    let mut limits = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    win32(unsafe {
        SetInformationJobObject(
            job.as_raw_handle(), JobObjectExtendedLimitInformation,
            (&limits as *const JOBOBJECT_EXTENDED_LIMIT_INFORMATION).cast(),
            size_of_val(&limits) as u32,
        )
    })?;
    Ok(job)
}

fn active_processes(job: &OwnedHandle) -> io::Result<u32> {
    let mut accounting = JOBOBJECT_BASIC_ACCOUNTING_INFORMATION::default();
    win32(unsafe {
        QueryInformationJobObject(
            job.as_raw_handle(), JobObjectBasicAccountingInformation,
            (&mut accounting as *mut JOBOBJECT_BASIC_ACCOUNTING_INFORMATION).cast(),
            size_of_val(&accounting) as u32, null_mut(),
        )
    })?;
    Ok(accounting.ActiveProcesses)
}

fn pipe() -> io::Result<(File, OwnedHandle)> {
    let mut read = null_mut();
    let mut write = null_mut();
    let attributes = SECURITY_ATTRIBUTES {
        nLength: size_of::<SECURITY_ATTRIBUTES>() as u32,
        lpSecurityDescriptor: null_mut(),
        bInheritHandle: 1,
    };
    win32(unsafe { CreatePipe(&mut read, &mut write, &attributes, 0) })?;
    let read = unsafe { File::from_raw_handle(read) };
    let write = unsafe { OwnedHandle::from_raw_handle(write) };
    win32(unsafe { SetHandleInformation(read.as_raw_handle(), HANDLE_FLAG_INHERIT, 0) })?;
    Ok((read, write))
}

/// A verifier pipe has one reader. Peek before reading so an inherited writer
/// cannot extend the verifier's deadline.
pub(crate) struct VerifierPipe(pub(crate) File);

impl Read for VerifierPipe {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        if buf.is_empty() {
            return Ok(0);
        }
        let mut available = 0;
        if unsafe {
            PeekNamedPipe(self.0.as_raw_handle(), null_mut(), 0, null_mut(), &mut available, null_mut())
        } == 0 {
            let error = io::Error::last_os_error();
            return if error.raw_os_error() == Some(ERROR_BROKEN_PIPE as i32) { Ok(0) } else { Err(error) };
        }
        if available == 0 {
            return Err(io::ErrorKind::WouldBlock.into());
        }
        let length = buf.len().min(available as usize);
        self.0.read(&mut buf[..length])
    }
}

struct AttributeList {
    _storage: Vec<usize>,
    ptr: LPPROC_THREAD_ATTRIBUTE_LIST,
}

impl AttributeList {
    fn new() -> io::Result<Self> {
        let mut size = 0;
        unsafe { InitializeProcThreadAttributeList(null_mut(), 2, 0, &mut size) };
        let error = io::Error::last_os_error();
        if error.raw_os_error() != Some(ERROR_INSUFFICIENT_BUFFER as i32) || size == 0 {
            return Err(error);
        }
        // The API requires naturally aligned storage that outlives the list.
        let mut storage = vec![0_usize; size.div_ceil(size_of::<usize>())];
        let ptr = storage.as_mut_ptr().cast();
        win32(unsafe { InitializeProcThreadAttributeList(ptr, 2, 0, &mut size) })?;
        Ok(Self { _storage: storage, ptr })
    }

    fn add(&self, attribute: u32, handles: &[HANDLE]) -> io::Result<()> {
        win32(unsafe {
            UpdateProcThreadAttribute(
                self.ptr, 0, attribute as usize, handles.as_ptr().cast::<c_void>(),
                size_of_val(handles), null_mut(), null_mut(),
            )
        })
    }
}

impl Drop for AttributeList {
    fn drop(&mut self) {
        unsafe { DeleteProcThreadAttributeList(self.ptr) };
    }
}

fn wide(text: &OsStr) -> io::Result<Vec<u16>> {
    let mut value: Vec<_> = text.encode_wide().collect();
    if value.contains(&0) {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "browser argument contains NUL"));
    }
    value.push(0);
    Ok(value)
}

fn command_line(program: &OsStr, args: &[&OsStr]) -> io::Result<Vec<u16>> {
    const QUOTE: u16 = b'"' as u16;
    const SLASH: u16 = b'\\' as u16;
    let mut command = Vec::new();
    for arg in std::iter::once(program).chain(args.iter().copied()) {
        if !command.is_empty() {
            command.push(b' ' as u16);
        }
        command.push(QUOTE);
        let mut slashes = 0;
        for code in arg.encode_wide() {
            if code == 0 {
                return Err(io::Error::new(io::ErrorKind::InvalidInput, "browser argument contains NUL"));
            }
            if code == SLASH {
                slashes += 1;
                continue;
            }
            let escaped = if code == QUOTE { slashes * 2 + 1 } else { slashes };
            command.extend(std::iter::repeat_n(SLASH, escaped));
            command.push(code);
            slashes = 0;
        }
        command.extend(std::iter::repeat_n(SLASH, slashes * 2));
        command.push(QUOTE);
    }
    command.push(0);
    Ok(command)
}

fn win32(result: i32) -> io::Result<()> {
    if result == 0 { Err(io::Error::last_os_error()) } else { Ok(()) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::{Command, Stdio};

    #[test]
    #[ignore = "only launched as the child of the owning-job test"]
    fn tree_child() {
        let run = std::env::current_exe().unwrap();
        let mut descendant = Command::new(run)
            .args(["--exact", "io::windows_browser_service::tests::tree_descendant", "--ignored"])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .expect("spawn descendant within inherited job");
        let _ = descendant.wait();
    }

    #[test]
    #[ignore = "only launched as a descendant of the owning-job test"]
    fn tree_descendant() {
        std::thread::sleep(Duration::from_secs(30));
    }

    #[test]
    fn closing_the_job_reaps_the_child_and_its_live_descendant() {
        let exe = std::env::current_exe().unwrap();
        let args = ["--exact", "io::windows_browser_service::tests::tree_child", "--ignored"];
        let args: Vec<_> = args.iter().map(OsStr::new).collect();
        let owner = BrowserChild::spawn(&exe, &args, false).unwrap();
        let deadline = Instant::now() + CLEANUP_TIMEOUT;
        while active_processes(&owner.job).unwrap() != 2 {
            assert!(Instant::now() < deadline, "the owner did not contain both live processes");
            std::thread::sleep(Duration::from_millis(5));
        }
        let root = owner.process.try_clone().unwrap();
        let descendant = descendant_handle(&owner.job, owner.pid);
        drop(owner);
        for process in [root, descendant] {
            assert_eq!(unsafe { WaitForSingleObject(process.as_raw_handle(), 5000) }, WAIT_OBJECT_0);
        }
    }

    fn descendant_handle(job: &OwnedHandle, root: u32) -> OwnedHandle {
        use windows_sys::Win32::System::{
            JobObjects::JobObjectBasicProcessIdList,
            Threading::{OpenProcess, PROCESS_SYNCHRONIZE},
        };
        #[repr(C)]
        struct Pids {
            assigned: u32,
            listed: u32,
            list: [usize; 2],
        }
        let mut pids = Pids { assigned: 0, listed: 0, list: [0; 2] };
        win32(unsafe {
            QueryInformationJobObject(
                job.as_raw_handle(), JobObjectBasicProcessIdList,
                (&mut pids as *mut Pids).cast(), size_of::<Pids>() as u32, null_mut(),
            )
        }).unwrap();
        assert_eq!((pids.assigned, pids.listed), (2, 2));
        let pid = pids.list.into_iter().map(|pid| pid as u32).find(|pid| *pid != root).unwrap();
        let process = unsafe { OpenProcess(PROCESS_SYNCHRONIZE, 0, pid) };
        assert!(!process.is_null());
        unsafe { OwnedHandle::from_raw_handle(process) }
    }
}
