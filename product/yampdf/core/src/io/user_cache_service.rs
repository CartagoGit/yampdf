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
/// Unix users, checking the opened handle as well as the pathname.
pub(crate) fn open_owned_regular_file(path: &Path) -> io::Result<File> {
    let parent = path.parent().ok_or_else(|| io::Error::other("cache file has no parent"))?;
    validate_directory_chain(parent)?;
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
            match TempDir::create_private_directory(path) {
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
    #[cfg(not(unix))]
    {
        // Windows ACLs are inherited from the per-user cache parent and are
        // not inspected here. Symlink/reparse-point checks still apply.
        let _ = metadata;
    }
    Ok(())
}

pub(crate) fn secure_existing_private_directory(path: &Path) -> io::Result<()> {
    match fs::symlink_metadata(path) {
        Ok(_) => ensure_private_directory(path),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error),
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
