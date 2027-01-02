//! Platform-independent path and ownership rules for user-owned runtime caches.

use std::fs::{self, File, OpenOptions};
use std::io::{self, Read};
use std::path::{Path, PathBuf};

use crate::io::process_guard::TempDir;

#[cfg(all(unix, not(target_os = "macos")))]
pub(crate) fn unix_cache_base(xdg: Option<PathBuf>, home: Option<PathBuf>) -> Option<PathBuf> {
    xdg.filter(|path| path.is_absolute())
        .or_else(|| home.filter(|path| path.is_absolute()).map(|path| path.join(".cache")))
}

/// Resolve an absolute, per-user cache base independently of the caller's cwd.
pub(crate) fn user_cache_base() -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    let base = std::env::var_os("LOCALAPPDATA").map(PathBuf::from).filter(|path| path.is_absolute())?;
    #[cfg(target_os = "macos")]
    let base = std::env::var_os("HOME").map(PathBuf::from).filter(|path| path.is_absolute())?.join("Library/Caches");
    #[cfg(all(unix, not(target_os = "macos")))]
    let base = unix_cache_base(
        std::env::var_os("XDG_CACHE_HOME").map(PathBuf::from),
        std::env::var_os("HOME").map(PathBuf::from),
    )?;
    #[cfg(not(any(unix, windows)))]
    let base = std::env::var_os("HOME").map(PathBuf::from).filter(|path| path.is_absolute())?.join(".cache");
    Some(base.join("yampdf"))
}

/// Read-only check for a legacy cache location before the engine resolver
/// selects it. On Windows this deliberately walks only existing components;
/// a missing leaf may be created later with its own protected DACL.
pub(crate) fn cache_ancestors_are_safe(path: &Path) -> bool {
    #[cfg(windows)]
    {
        match fs::symlink_metadata(path) {
            Ok(metadata) => {
                if !regular_directory(&metadata) { return false; }
                let Some(parent) = path.parent() else { return false; };
                windows_security::validate_directory(path).is_ok()
                    && windows_security::validate_ancestors(parent).is_ok()
            }
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                let mut existing = path;
                loop {
                    let Some(parent) = existing.parent() else { return false; };
                    if parent == existing { return false; }
                    existing = parent;
                    match fs::symlink_metadata(existing) {
                        Ok(metadata) => {
                            if !regular_directory(&metadata) { return false; }
                            return windows_security::validate_ancestors(existing).is_ok();
                        }
                        Err(error) if error.kind() == io::ErrorKind::NotFound => continue,
                        Err(_) => return false,
                    }
                }
            }
            Err(_) => false,
        }
    }
    #[cfg(not(windows))]
    {
        let _ = path;
        true
    }
}

/// Offline is an explicit opt-in, normalized identically for both toolchains.
pub(crate) fn offline_requested(explicit: bool, environment: Option<&str>) -> bool {
    explicit || environment.is_some_and(|value| matches!(value.trim().to_ascii_lowercase().as_str(), "1" | "true" | "yes"))
}

fn regular_directory(metadata: &fs::Metadata) -> bool {
    let regular = metadata.is_dir() && !metadata.file_type().is_symlink();
    #[cfg(windows)]
    let regular = {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0000_0400;
        regular && metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT == 0
    };
    regular
}

/// Inspect the directory one entry at a time before ZipArchive builds its
/// in-memory index. zip 9.9.0's iterable interface is pinned exactly in
/// Cargo.toml. The final central entry can have at most three u16-sized
/// variable-length fields, so bounding the header span also bounds aggregate
/// directory metadata without implementing a ZIP parser ourselves.
pub(crate) fn preflight_zip_directory(file: &mut File, max_entries: usize, max_span: u64, checkpoint: impl Fn() -> io::Result<()>) -> io::Result<()> {
    let mut iterable = zip::unstable::read::ZipIterable::try_new(file, zip::read::Config::default())
        .map_err(|error| io::Error::other(format!("ZIP directory: {error}")))?;
    if iterable.len() > max_entries { return Err(io::Error::other("archive has too many entries")); }
    let mut first = None;
    for entry in iterable.files().map_err(|error| io::Error::other(format!("ZIP directory: {error}")))? {
        checkpoint()?;
        let entry = entry.map_err(|error| io::Error::other(format!("ZIP directory entry: {error}")))?;
        let start = entry.central_header_start();
        let first = *first.get_or_insert(start);
        if start.checked_sub(first).is_none_or(|span| span > max_span) {
            return Err(io::Error::other("ZIP central-directory metadata exceeds its limit"));
        }
    }
    checkpoint()
}

/// Archive member paths must resolve safely even when an archive prepared on
/// a Unix host is extracted on a case-insensitive Windows filesystem.
pub(crate) fn valid_member_path(name: &str) -> bool {
    if name.is_empty() || name.len() > 4096 { return false; }
    name.split('/').all(|component| {
        if component.is_empty() || component.len() > 255 || component == "." || component == ".."
            || component.ends_with(['.', ' '])
            || component.chars().any(|c| c.is_control() || matches!(c, '\\' | ':' | '<' | '>' | '"' | '|' | '?' | '*')) {
            return false;
        }
        let stem = component.split('.').next().unwrap_or_default().trim_end().to_ascii_uppercase();
        !matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$")
            && !["COM", "LPT"].iter().any(|prefix| stem.strip_prefix(*prefix).is_some_and(|suffix| {
                matches!(suffix, "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³")
            }))
    })
}

/// Read-only check used before trusting cache paths, including an ancestor
/// that might have been replaced by a symlink after activation.
fn validate_directory_chain(path: &Path) -> io::Result<()> {
    let metadata = fs::symlink_metadata(path)?;
    if !regular_directory(&metadata) {
        return Err(io::Error::other("path contains a symlink or non-directory component"));
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::{MetadataExt, PermissionsExt};
        let owner = metadata.uid();
        let mode = metadata.permissions().mode();
        // A sticky system directory such as /tmp cannot let another user
        // replace this user's children. Other group/world-writable ancestors
        // or ancestors owned by unrelated users are not safe cache roots.
        if (owner != 0 && owner != unsafe { libc::geteuid() })
            || (mode & 0o022 != 0 && mode & 0o1000 == 0) {
            return Err(io::Error::other("cache ancestor is writable or owned by another user"));
        }
    }
    if let Some(parent) = path.parent().filter(|parent| *parent != path) {
        validate_directory_chain(parent)?;
    }
    Ok(())
}

fn owned_regular_file(metadata: &fs::Metadata) -> bool {
    let regular = metadata.is_file() && !metadata.file_type().is_symlink();
    #[cfg(unix)]
    let regular = {
        use std::os::unix::fs::{MetadataExt, PermissionsExt};
        regular && metadata.uid() == unsafe { libc::geteuid() } && metadata.permissions().mode() & 0o022 == 0
    };
    #[cfg(windows)]
    let regular = {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0000_0400;
        regular && metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT == 0
    };
    regular
}

/// Refuse symlinks, non-regular objects and cache files writable by other
/// unprivileged users, checking the opened handle as well as the pathname.
pub(crate) fn open_owned_regular_file(path: &Path) -> io::Result<File> {
    let parent = path.parent().ok_or_else(|| io::Error::other("cache file has no parent"))?;
    validate_directory_chain(parent)?;
    #[cfg(windows)]
    windows_security::validate_ancestors(parent)?;
    if !owned_regular_file(&fs::symlink_metadata(path)?) {
        return Err(io::Error::other("cache member has an unexpected type or ownership"));
    }
    let mut options = OpenOptions::new();
    options.read(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK);
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        const FILE_FLAG_OPEN_REPARSE_POINT: u32 = 0x0020_0000;
        options.custom_flags(FILE_FLAG_OPEN_REPARSE_POINT);
    }
    let file = options.open(path)?;
    if !owned_regular_file(&file.metadata()?) {
        return Err(io::Error::other("cache member has an unexpected type or ownership"));
    }
    #[cfg(windows)]
    windows_security::validate_file(&file)?;
    Ok(file)
}

pub(crate) fn read_bounded_record(path: &Path, max_bytes: u64) -> io::Result<Vec<u8>> {
    let file = open_owned_regular_file(path)?;
    let size = file.metadata()?.len();
    if size > max_bytes { return Err(io::Error::other("cache activation record exceeds its byte limit")); }
    let mut bytes = Vec::with_capacity(size as usize);
    file.take(max_bytes + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > max_bytes { return Err(io::Error::other("cache activation record exceeds its byte limit")); }
    Ok(bytes)
}

pub(crate) fn ensure_directory_chain(path: &Path) -> io::Result<()> {
    match fs::symlink_metadata(path) {
        Ok(metadata) if regular_directory(&metadata) => {}
        Ok(_) => return Err(io::Error::other("path contains a symlink or non-directory component")),
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            let parent = path.parent().ok_or_else(|| io::Error::other("invalid user cache path"))?;
            ensure_directory_chain(parent)?;
            validate_directory_chain(parent)?;
            #[cfg(windows)]
            windows_security::validate_ancestors(parent)?;
            #[cfg(windows)]
            let created = windows_security::create_private_directory(path);
            #[cfg(not(windows))]
            let created = TempDir::create_private_directory(path);
            match created {
                Ok(()) => return Ok(()),
                Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
                Err(error) => return Err(error),
            }
        }
        Err(error) => return Err(error),
    }
    if let Some(parent) = path.parent().filter(|parent| *parent != path) {
        ensure_directory_chain(parent)?;
        validate_directory_chain(parent)?;
    }
    let metadata = fs::symlink_metadata(path)?;
    if !regular_directory(&metadata) {
        return Err(io::Error::other("path contains a symlink or non-directory component"));
    }
    Ok(())
}

/// Create or repair a cache-owned directory. Only the cache leaf and its
/// lock directories are restricted; existing ancestors such as XDG_CACHE_HOME
/// may use their normal user-owned permissions.
pub(crate) fn ensure_private_directory(path: &Path) -> io::Result<()> {
    ensure_directory_chain(path)?;
    let metadata = fs::symlink_metadata(path)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::{MetadataExt, PermissionsExt};
        if metadata.uid() != unsafe { libc::geteuid() } {
            return Err(io::Error::other("directory is not owned by the current user"));
        }
        if metadata.permissions().mode() & 0o777 != 0o700 {
            fs::set_permissions(path, fs::Permissions::from_mode(0o700))?;
        }
    }
    #[cfg(windows)]
    {
        if let Some(parent) = path.parent() {
            windows_security::validate_ancestors(parent)?;
        }
        windows_security::validate_directory(path)?;
        let _ = metadata;
    }
    #[cfg(not(any(unix, windows)))]
    let _ = metadata;
    Ok(())
}

pub(crate) fn secure_existing_private_directory(path: &Path) -> io::Result<()> {
    match fs::symlink_metadata(path) {
        Ok(_) => ensure_private_directory(path),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error),
    }
}


#[cfg(windows)]
mod windows_security {
    use super::*;
    use std::ffi::c_void;
    use std::mem::{offset_of, size_of};
    use std::os::windows::fs::OpenOptionsExt;
    use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
    use std::ptr::null_mut;
    use windows_sys::Win32::Security::{
        ACCESS_ALLOWED_ACE, ACE_HEADER, ACL_SIZE_INFORMATION, AclSizeInformation,
        DACL_SECURITY_INFORMATION, EqualSid, GetAce, GetAclInformation,
        GetKernelObjectSecurity, GetLengthSid, GetSecurityDescriptorDacl,
        GetSecurityDescriptorOwner, GetTokenInformation, INHERIT_ONLY_ACE,
        IsValidAcl, IsValidSid, IsWellKnownSid, OWNER_SECURITY_INFORMATION,
        PSID, TOKEN_QUERY, TOKEN_USER, TokenUser, WinBuiltinAdministratorsSid,
        WinCreatorOwnerSid, WinLocalSystemSid,
    };
    use windows_sys::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

    const SECURITY_DATA_LIMIT: u32 = 128 * 1024;
    const ACE_LIMIT: u32 = 4096;
    const READ_CONTROL: u32 = 0x0002_0000;
    const FILE_READ_ATTRIBUTES: u32 = 0x80;
    const FILE_FLAG_BACKUP_SEMANTICS: u32 = 0x0200_0000;
    const FILE_FLAG_OPEN_REPARSE_POINT: u32 = 0x0020_0000;

    // DELETE_CHILD, DELETE, WRITE_DAC, WRITE_OWNER and generic write/all
    // rights permit replacement or privilege changes on cache ancestors.
    const REPLACEMENT_RIGHTS: u32 = 0x40 | 0x0001_0000 | 0x0004_0000
        | 0x0008_0000 | 0x4000_0000 | 0x1000_0000 | 0x0200_0000;
    const WRITE_RIGHTS: u32 = REPLACEMENT_RIGHTS | 0x2 | 0x4 | 0x10 | 0x100;

    fn error() -> io::Error {
        io::Error::other("Windows cache owner or ACL does not protect it from other users")
    }

    fn contextual_error(path: &Path, rights: u32) -> io::Error {
        io::Error::other(format!(
            "Windows cache owner or ACL does not protect {} from other users (relevant rights mask 0x{rights:08x})",
            path.display()
        ))
    }

    // Aligned bounded storage for Win32's variable-length structures, with
    // the SID/ACL pointers remaining valid while the returned vector lives.
    fn security_buffer(query: impl Fn(*mut c_void, u32, &mut u32) -> i32) -> io::Result<Vec<usize>> {
        let mut required = 0;
        query(null_mut(), 0, &mut required);
        if required == 0 || required > SECURITY_DATA_LIMIT {
            return Err(error());
        }
        let mut data = vec![0usize; (required as usize).div_ceil(size_of::<usize>())];
        let length = data.len() as u32 * size_of::<usize>() as u32;
        if query(data.as_mut_ptr().cast(), length, &mut required) == 0 || required > length {
            return Err(error());
        }
        Ok(data)
    }

    struct UserSid {
        _token_information: Vec<usize>,
        sid: PSID,
    }

    impl UserSid {
        fn current() -> io::Result<Self> {
            let mut handle = null_mut();
            // The token handle is transferred to RAII ownership on success.
            if unsafe { OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut handle) } == 0 {
                return Err(io::Error::last_os_error());
            }
            let token = unsafe { OwnedHandle::from_raw_handle(handle) };
            let data = security_buffer(|buffer, length, required| unsafe {
                GetTokenInformation(token.as_raw_handle(), TokenUser, buffer, length, required)
            })?;
            if data.len() * size_of::<usize>() < size_of::<TOKEN_USER>() {
                return Err(error());
            }
            let sid = unsafe { (*data.as_ptr().cast::<TOKEN_USER>()).User.Sid };
            if sid.is_null() || unsafe { IsValidSid(sid) } == 0 {
                return Err(error());
            }
            Ok(Self { _token_information: data, sid })
        }

        fn matches(&self, sid: PSID) -> bool {
            unsafe { EqualSid(self.sid, sid) != 0 }
        }

        fn sddl_sid(&self) -> io::Result<String> {
            use windows_sys::Win32::Foundation::LocalFree;
            use windows_sys::Win32::Security::Authorization::ConvertSidToStringSidW;
            let mut value = std::ptr::null_mut();
            if unsafe { ConvertSidToStringSidW(self.sid, &mut value) } == 0 || value.is_null() {
                return Err(io::Error::last_os_error());
            }
            let mut length = 0usize;
            unsafe { while *value.add(length) != 0 { length += 1; } }
            let result = String::from_utf16(unsafe { std::slice::from_raw_parts(value, length) })
                .map_err(|_| error());
            unsafe { LocalFree(value.cast()); }
            result
        }
    }

    fn privileged(sid: PSID) -> bool {
        // Windows Modules Installer is an OS principal with a documented
        // fixed service SID. Use the complete SID, never a service prefix.
        // https://learn.microsoft.com/en-us/archive/msdn-magazine/2008/november/access-control-understanding-windows-file-and-registry-permissions
        #[repr(C)]
        struct TrustedInstallerSid {
            revision: u8,
            count: u8,
            authority: [u8; 6],
            subauthorities: [u32; 6],
        }
        let mut installer = TrustedInstallerSid {
            revision: 1,
            count: 6,
            authority: [0, 0, 0, 0, 0, 5],
            subauthorities: [80, 956008885, 3418522649, 1831038044, 1853292631, 2271478464],
        };
        unsafe { IsWellKnownSid(sid, WinLocalSystemSid) != 0
            || IsWellKnownSid(sid, WinBuiltinAdministratorsSid) != 0
            || EqualSid(sid, (&mut installer as *mut TrustedInstallerSid).cast()) != 0 }
    }

    // Inspect the security descriptor of an already-opened object, avoiding
    // a separate path-based ACL lookup. System/admin owners are trusted OS
    // principals. All nonordinary ACE types fail closed.
    fn validate_handle(file: &File, user: &UserSid, ancestor: bool) -> io::Result<()> {
        let mut data = security_buffer(|buffer, length, required| unsafe {
            GetKernelObjectSecurity(file.as_raw_handle(), OWNER_SECURITY_INFORMATION | DACL_SECURITY_INFORMATION,
                buffer, length, required)
        })?;
        let descriptor = data.as_mut_ptr().cast();
        let mut owner = null_mut();
        let mut ignored = 0;
        let mut present = 0;
        let mut acl = null_mut();
        // Win32 supplies a self-relative security descriptor. Its pointers
        // are valid until data is dropped at the end of this function.
        unsafe {
            if GetSecurityDescriptorOwner(descriptor, &mut owner, &mut ignored) == 0
                || owner.is_null() || IsValidSid(owner) == 0
                || GetSecurityDescriptorDacl(descriptor, &mut present, &mut acl, &mut ignored) == 0
                || present == 0 || acl.is_null() || IsValidAcl(acl) == 0 {
                return Err(error());
            }
        }
        let current_owner = user.matches(owner);
        if !current_owner && !privileged(owner) {
            return Err(error());
        }
        // Ancestors need only be protected against replacement of the cache
        // leaf; actual cache objects also reject ordinary data-write grants.
        let rights = if ancestor { REPLACEMENT_RIGHTS } else { WRITE_RIGHTS };
        let mut size = ACL_SIZE_INFORMATION::default();
        if unsafe { GetAclInformation(acl, (&mut size as *mut ACL_SIZE_INFORMATION).cast(),
            size_of::<ACL_SIZE_INFORMATION>() as u32, AclSizeInformation) } == 0 || size.AceCount > ACE_LIMIT {
            return Err(error());
        }
        for index in 0..size.AceCount {
            let mut raw = null_mut();
            if unsafe { GetAce(acl, index, &mut raw) } == 0 || raw.is_null() {
                return Err(error());
            }
            let header = unsafe { &*raw.cast::<ACE_HEADER>() };
            // Ordinary deny ACEs cannot grant access. Object/callback ACEs
            // have different layouts, so accept only ordinary allow ACEs.
            match header.AceType {
                1 => continue,
                0 => {},
                _ => return Err(error()),
            }
            let sid_offset = offset_of!(ACCESS_ALLOWED_ACE, SidStart);
            let ace_size = header.AceSize as usize;
            if ace_size < sid_offset + 8 {
                return Err(error());
            }
            let ace = unsafe { &*raw.cast::<ACCESS_ALLOWED_ACE>() };
            let sid: PSID = unsafe { raw.cast::<u8>().add(sid_offset).cast() };
            // SID's byte size is eight fixed bytes plus four per subauthority.
            // Check the count against the ACE before asking Win32 to read it.
            let expected = 8 + 4 * unsafe { *sid.cast::<u8>().add(1) } as usize;
            if expected > ace_size - sid_offset || unsafe { IsValidSid(sid) } == 0
                || unsafe { GetLengthSid(sid) } as usize != expected {
                return Err(error());
            }
            let inherit_only = header.AceFlags as u32 & INHERIT_ONLY_ACE != 0;
            // System-owned ancestors may grant rights on other users' future
            // child objects. Every actual component is checked separately.
            let creator_owner = unsafe { IsWellKnownSid(sid, WinCreatorOwnerSid) } != 0;
            // An inherit-only ACE affects future children, not this ancestor
            // object. It is therefore safe while validating an ancestor even
            // when its principal is Everyone; effective rights on cache
            // objects remain subject to WRITE_RIGHTS below.
            let safe_inheritance = (ancestor && inherit_only) || (creator_owner && current_owner);
            if ace.Mask & rights != 0 && !user.matches(sid) && !privileged(sid) && !safe_inheritance {
                return Err(error());
            }
        }
        Ok(())
    }

    fn directory_handle(path: &Path) -> io::Result<File> {
        let file = OpenOptions::new().read(true)
            .access_mode(READ_CONTROL | FILE_READ_ATTRIBUTES)
            .custom_flags(FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT)
            .open(path)?;
        if !regular_directory(&file.metadata()?) {
            return Err(error());
        }
        Ok(file)
    }

    pub(super) fn validate_file(file: &File) -> io::Result<()> {
        validate_handle(file, &UserSid::current()?, false)
    }

    pub(super) fn validate_directory(path: &Path) -> io::Result<()> {
        validate_file(&directory_handle(path)?).map_err(|_| contextual_error(path, WRITE_RIGHTS))
    }

    pub(super) fn validate_ancestors(path: &Path) -> io::Result<()> {
        let user = UserSid::current()?;
        for directory in path.ancestors().filter(|directory| !directory.as_os_str().is_empty()) {
            validate_handle(&directory_handle(directory)?, &user, true)
                .map_err(|_| contextual_error(directory, REPLACEMENT_RIGHTS))?;
        }
        Ok(())
    }

    pub(super) fn create_private_directory(path: &Path) -> io::Result<()> {
        use std::os::windows::ffi::OsStrExt;
        use windows_sys::Win32::Foundation::LocalFree;
        use windows_sys::Win32::Security::Authorization::{
            ConvertStringSecurityDescriptorToSecurityDescriptorW, SDDL_REVISION_1,
        };
        use windows_sys::Win32::Security::{PSECURITY_DESCRIPTOR, SECURITY_ATTRIBUTES};
        use windows_sys::Win32::Storage::FileSystem::CreateDirectoryW;

        let user = UserSid::current()?;
        let user_sid = user.sddl_sid()?;
        // Create the leaf with inheritance disabled; setting an ACL after
        // creation leaves a race in which another user can access the cache.
        let sddl_text = format!("D:P(A;OICI;FA;;;{user_sid})(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)");
        let sddl: Vec<u16> = sddl_text.encode_utf16().chain(Some(0)).collect();
        let mut descriptor: PSECURITY_DESCRIPTOR = std::ptr::null_mut();
        if unsafe { ConvertStringSecurityDescriptorToSecurityDescriptorW(
            sddl.as_ptr(), SDDL_REVISION_1, &mut descriptor, std::ptr::null_mut(),
        ) } == 0 {
            return Err(io::Error::last_os_error());
        }
        let attributes = SECURITY_ATTRIBUTES {
            nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32,
            lpSecurityDescriptor: descriptor,
            bInheritHandle: 0,
        };
        let wide: Vec<u16> = path.as_os_str().encode_wide().chain(Some(0)).collect();
        let created = unsafe { CreateDirectoryW(wide.as_ptr(), &attributes) } != 0;
        let error = if created { None } else { Some(io::Error::last_os_error()) };
        unsafe { LocalFree(descriptor); }
        match error { Some(error) => Err(error), None => Ok(()) }
    }
}


#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn portable_member_paths_disallow_windows_and_unix_escapes() {
        for name in ["", "/etc/passwd", "../outside", "a/../outside", "a//b", "a/./b", "C:/outside", "C:outside", "a\\..\\outside", "\\\\server\\share", "a/stream:ads", "a/NUL.txt", "a/com1", "a/LPT².txt", "a/trailing.", "a/trailing ", "a/\0bad", "a/?.txt"] {
            assert!(!valid_member_path(name), "accepted {name:?}");
        }
        assert!(valid_member_path("chrome-headless-shell-linux64/locales/en-US.pak"));
        assert!(valid_member_path("dart-sass/src/dart"));
    }

    #[cfg(unix)]
    #[test]
    fn a_writable_non_sticky_ancestor_is_refused_before_cache_creation() {
        use std::os::unix::fs::PermissionsExt;
        let temp = TempDir::create(&std::env::temp_dir(), "cache-parent-").unwrap();
        let parent = temp.path().join("unsafe");
        fs::create_dir(&parent).unwrap();
        fs::set_permissions(&parent, fs::Permissions::from_mode(0o777)).unwrap();
        let cache = parent.join("runtime-cache");
        assert!(ensure_private_directory(&cache).is_err());
        assert!(!cache.exists());
    }

    #[cfg(windows)]
    #[test]
    fn native_windows_acl_refuses_other_user_write_access() {
        use std::process::Command;

        let base = PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap());
        let temp = TempDir::create(&base, "yampdf-acl-test-").unwrap();
        let cache = temp.path().join("cache");
        ensure_private_directory(&cache).unwrap();
        let file = cache.join("activation.json");
        fs::write(&file, b"record").unwrap();
        open_owned_regular_file(&file).unwrap();

        // Everyone's numeric SID is independent of the OS language.
        let grant = |path: &Path, rights: &str| {
            assert!(Command::new("icacls.exe").arg(path).args(["/grant", rights])
                .output().unwrap().status.success());
        };
        // A non-replacement write grant on an inherited parent is compatible
        // with creating a newly protected leaf, and the creator can use it.
        grant(temp.path(), "*S-1-1-0:(WD)");
        let inherited_parent = temp.path().join("inherited-parent");
        ensure_private_directory(&inherited_parent).unwrap();
        let inherited_file = inherited_parent.join("record.json");
        fs::write(&inherited_file, b"record").unwrap();
        open_owned_regular_file(&inherited_file).unwrap();
        fs::remove_file(&inherited_file).unwrap();
        fs::remove_dir(&inherited_parent).unwrap();

        grant(&file, "*S-1-1-0:(M)");
        assert!(open_owned_regular_file(&file).is_err());
        fs::remove_file(&file).unwrap();

        // A data-write grant without delete-child must still be rejected for
        // an activated cache member, even though the parent remains private.
        let write_only = cache.join("write-only.json");
        fs::write(&write_only, b"record").unwrap();
        assert!(Command::new("icacls.exe").arg(&write_only).args(["/grant", "*S-1-1-0:(W)"])
            .output().unwrap().status.success());
        assert!(open_owned_regular_file(&write_only).is_err());
        fs::remove_file(&write_only).unwrap();

        grant(&cache, "*S-1-1-0:(M)");
        assert!(ensure_private_directory(&cache).is_err());
        let child = cache.join("child");
        assert!(ensure_private_directory(&child).is_err());
        assert!(!child.exists());
    }

    #[test]
    fn normalized_offline_policy_matches_both_toolchains() {
        for value in ["1", "true", " YES ", " True\n"] {
            assert!(offline_requested(false, Some(value)));
        }
        for value in ["0", "false", "", "unknown"] {
            assert!(!offline_requested(false, Some(value)));
        }
        assert!(offline_requested(true, None));
    }
}
