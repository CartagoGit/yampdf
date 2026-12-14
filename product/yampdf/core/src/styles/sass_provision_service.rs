//! On-demand verified Dart Sass provisioning for the current host only.
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::path::{Component, Path, PathBuf};

use flate2::read::GzDecoder;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::contract::errors_constant::{YamPdfError, COMPILE_FAILED, IO_ERROR, SECURITY_POLICY, UNSUPPORTED_PLATFORM};
use crate::styles::sass_toolchain::{host_target_key, manifest, target, SassTarget};
use crate::io::process_guard::TempDir;

const MAX_ARCHIVE_BYTES: u64 = 64 * 1024 * 1024;
const MAX_EXPANDED_BYTES: u64 = 32 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES: usize = 256;
const MAX_ACTIVATION_BYTES: u64 = 4096;
const DOWNLOAD_TIMEOUT_MS: u64 = 120_000;
const CONNECT_TIMEOUT_MS: u64 = 30_000;

#[derive(Debug, Serialize, Deserialize)]
struct Activation {
    version: String,
    target: String,
    archive_sha256: String,
    runtime_sha256: String,
    snapshot_sha256: String,
    license_sha256: String,
}

fn sass_error(message: impl Into<String>) -> YamPdfError {
    YamPdfError::new(COMPILE_FAILED, "styles", message)
}

fn target_files(pin: &SassTarget) -> [(&str, u64, &str); 3] {
    [
        (&pin.runtime_path, pin.runtime_bytes, &pin.runtime_sha256),
        (&pin.snapshot_path, pin.snapshot_bytes, &pin.snapshot_sha256),
        (&pin.license_path, pin.license_bytes, &pin.license_sha256),
    ]
}

fn hash_file(path: &Path, expected_size: u64, expected_hash: &str) -> io::Result<()> {
    let meta = fs::symlink_metadata(path)?;
    if !meta.is_file() || meta.len() != expected_size || meta.len() > MAX_EXPANDED_BYTES {
        return Err(io::Error::other("Sass cache member has an unexpected type or size"));
    }
    let mut file = File::open(path)?;
    let mut hash = Sha256::new();
    let mut count = 0u64;
    let mut buf = [0; 65536];
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 { break; }
        count += n as u64;
        if count > expected_size { return Err(io::Error::other("Sass cache member exceeds its bound")); }
        hash.update(&buf[..n]);
    }
    let got = hex(&hash.finalize());
    if count != expected_size || got != expected_hash {
        return Err(io::Error::other("Sass cache member checksum mismatch"));
    }
    Ok(())
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn activation_path(root: &Path) -> PathBuf { root.join("sass.lock.json") }

fn activation_size(metadata: &fs::Metadata) -> io::Result<usize> {
    let regular = metadata.is_file();
    #[cfg(windows)]
    let regular = {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0000_0400;
        regular && metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT == 0
    };
    if !regular || metadata.len() > MAX_ACTIVATION_BYTES {
        return Err(io::Error::other("Sass activation record has an unexpected type or size"));
    }
    Ok(metadata.len() as usize)
}

fn open_activation(path: &Path) -> io::Result<(File, usize)> {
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
    let size = activation_size(&file.metadata()?)?;
    Ok((file, size))
}

fn read_activation(path: &Path) -> io::Result<Activation> {
    activation_size(&fs::symlink_metadata(path)?)?;
    let (file, size) = open_activation(path)?;
    let mut bytes = Vec::with_capacity(size);
    file.take(MAX_ACTIVATION_BYTES + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > MAX_ACTIVATION_BYTES {
        return Err(io::Error::other("Sass activation record exceeds its byte limit"));
    }
    serde_json::from_slice(&bytes).map_err(io::Error::other)
}

fn verify_activation(root: &Path, version: &str, key: &str, pin: &SassTarget) -> io::Result<()> {
    let record = read_activation(&activation_path(root))?;
    if record.version != version || record.target != key
        || record.archive_sha256 != pin.archive_sha256
        || record.runtime_sha256 != pin.runtime_sha256
        || record.snapshot_sha256 != pin.snapshot_sha256
        || record.license_sha256 != pin.license_sha256
    {
        return Err(io::Error::other("Sass activation record does not match the manifest"));
    }
    for (relative, size, hash) in target_files(pin) {
        hash_file(&root.join(relative), size, hash)?;
    }
    Ok(())
}

#[cfg(all(unix, not(target_os = "macos")))]
fn unix_cache_base(xdg: Option<PathBuf>, home: Option<PathBuf>) -> Option<PathBuf> {
    xdg.filter(|path| path.is_absolute())
        .or_else(|| home.filter(|path| !path.as_os_str().is_empty()).map(|path| path.join(".cache")))
}

/// A stable per-user cache independent of the installed package's writability.
pub(crate) fn user_cache_root() -> Option<PathBuf> {
    #[cfg(test)]
    if let Some(path) = std::env::var_os("YAMPDF_SASS_CACHE_DIR") {
        return Some(PathBuf::from(path));
    }
    #[cfg(target_os = "windows")]
    let base = std::env::var_os("LOCALAPPDATA").filter(|value| !value.is_empty()).map(PathBuf::from)?;
    #[cfg(target_os = "macos")]
    let base = std::env::var_os("HOME").filter(|value| !value.is_empty()).map(PathBuf::from)?.join("Library/Caches");
    #[cfg(all(unix, not(target_os = "macos")))]
    let base = unix_cache_base(
        std::env::var_os("XDG_CACHE_HOME").map(PathBuf::from),
        std::env::var_os("HOME").map(PathBuf::from),
    )?;
    Some(base.join("yampdf/sass"))
}

fn cache_root(parent: &Path, version: &str, key: &str) -> PathBuf {
    parent.join(version).join(key)
}

fn ensure_directory_chain(path: &Path) -> io::Result<()> {
    match fs::symlink_metadata(path) {
        Ok(metadata) if metadata.is_dir() && !metadata.file_type().is_symlink() => {}
        Ok(_) => return Err(io::Error::other("path contains a symlink or non-directory component")),
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            let parent = path.parent().ok_or_else(|| io::Error::other("invalid Sass cache path"))?;
            ensure_directory_chain(parent)?;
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
    }
    let metadata = fs::symlink_metadata(path)?;
    if !metadata.is_dir() || metadata.file_type().is_symlink() {
        return Err(io::Error::other("path contains a symlink or non-directory component"));
    }
    Ok(())
}

/// Create or repair a cache-owned directory. Only the Sass cache leaf and its
/// lock directories are restricted; existing ancestors such as XDG_CACHE_HOME
/// may use their normal user-owned permissions.
fn ensure_private_directory(path: &Path) -> io::Result<()> {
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

fn secure_existing_private_directory(path: &Path) -> io::Result<()> {
    match fs::symlink_metadata(path) {
        Ok(_) => ensure_private_directory(path),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error),
    }
}

fn download_archive(pin: &SassTarget, path: &Path) -> Result<(), YamPdfError> {
    crate::io::verified_download_service::download(
        &pin.url,
        path,
        crate::io::verified_download_service::DownloadPolicy {
            operation: "styles",
            transport_error_code: COMPILE_FAILED,
            timeout_ms: DOWNLOAD_TIMEOUT_MS,
            connect_timeout_ms: CONNECT_TIMEOUT_MS,
            max_bytes: MAX_ARCHIVE_BYTES,
            expected_bytes: Some(pin.archive_bytes),
            expected_sha256: Some(&pin.archive_sha256),
            create_new: true,
        },
    )?;
    Ok(())
}

fn valid_member_path(name: &str) -> bool {
    let path = Path::new(name);
    !path.is_absolute() && path.components().all(|part| matches!(part, Component::Normal(_)))
}

fn member_lookup<'a>(pin: &'a SassTarget, name: &str) -> Option<(&'a str, u64, &'a str)> {
    target_files(pin).into_iter().find(|(path, _, _)| *path == name)
}

fn write_member<R: Read>(mut source: R, destination: &Path, expected_size: u64, expected_hash: &str) -> io::Result<()> {
    let parent = destination.parent().ok_or_else(|| io::Error::other("invalid Sass member path"))?;
    fs::create_dir_all(parent)?;
    let mut file = OpenOptions::new().write(true).create_new(true).open(destination)?;
    let mut hash = Sha256::new();
    let mut total = 0u64;
    let mut buf = [0; 65536];
    loop {
        let n = source.read(&mut buf)?;
        if n == 0 { break; }
        total += n as u64;
        if total > expected_size || total > MAX_EXPANDED_BYTES {
            return Err(io::Error::other("Sass archive member exceeds its size bound"));
        }
        hash.update(&buf[..n]);
        file.write_all(&buf[..n])?;
    }
    if total != expected_size || hex(&hash.finalize()) != expected_hash {
        return Err(io::Error::other("Sass archive member checksum mismatch"));
    }
    file.sync_all()
}

fn extract_zip(archive_path: &Path, destination: &Path, pin: &SassTarget) -> io::Result<()> {
    let file = File::open(archive_path)?;
    let mut archive = zip::ZipArchive::new(file).map_err(io::Error::other)?;
    if archive.len() > MAX_ARCHIVE_ENTRIES { return Err(io::Error::other("Sass archive has too many entries")); }
    let mut expanded = 0u64;
    let mut found = [false; 3];
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(io::Error::other)?;
        let name = entry.name().map_err(io::Error::other)?.to_string();
        if !valid_member_path(name.trim_end_matches('/')) { return Err(io::Error::other("Sass ZIP contains an unsafe path")); }
        if let Some(mode) = entry.unix_mode() {
            let file_type = mode & 0o170000;
            if entry.is_dir() {
                if file_type != 0 && file_type != 0o040000 {
                    return Err(io::Error::other("Sass ZIP contains a non-directory entry marked as a directory"));
                }
            } else if file_type != 0 && file_type != 0o100000 {
                return Err(io::Error::other("Sass ZIP contains a non-regular file"));
            }
        }
        if entry.is_dir() { continue; }
        expanded = expanded.checked_add(entry.size()).ok_or_else(|| io::Error::other("Sass expansion size overflow"))?;
        if expanded > MAX_EXPANDED_BYTES { return Err(io::Error::other("Sass archive expansion exceeds its limit")); }
        if let Some((path, size, hash)) = member_lookup(pin, &name) {
            let slot = target_files(pin).iter().position(|(member, _, _)| *member == path).unwrap();
            if found[slot] || entry.size() != size { return Err(io::Error::other("Sass ZIP member is duplicated or has an invalid size")); }
            write_member(&mut entry, &destination.join(path), size, hash)?;
            found[slot] = true;
        }
    }
    if found.into_iter().any(|value| !value) { return Err(io::Error::other("Sass ZIP is missing a required member")); }
    Ok(())
}

fn read_tar_string(field: &[u8]) -> io::Result<String> {
    let end = field.iter().position(|byte| *byte == 0).unwrap_or(field.len());
    String::from_utf8(field[..end].to_vec()).map_err(io::Error::other)
}

fn tar_octal(field: &[u8]) -> io::Result<u64> {
    let text = read_tar_string(field)?;
    let text = text.trim_matches(|c| c == ' ' || c == '\0');
    if text.is_empty() { return Ok(0); }
    u64::from_str_radix(text, 8).map_err(io::Error::other)
}

fn extract_tar_gz(archive_path: &Path, destination: &Path, pin: &SassTarget) -> io::Result<()> {
    let file = File::open(archive_path)?;
    let mut tar = GzDecoder::new(file).take(MAX_EXPANDED_BYTES + 1024 * 1024);
    let mut found = [false; 3];
    let mut entries = 0usize;
    let mut expanded = 0u64;
    loop {
        let mut header = [0u8; 512];
        tar.read_exact(&mut header)?;
        if header.iter().all(|byte| *byte == 0) {
            let mut end = [0u8; 512];
            tar.read_exact(&mut end)?;
            if end.iter().any(|byte| *byte != 0) { return Err(io::Error::other("Sass tar has a malformed end marker")); }
            let mut trailing = [0u8; 4096];
            let mut trailing_bytes = 0u64;
            loop {
                let n = tar.read(&mut trailing)?;
                if n == 0 { break; }
                trailing_bytes += n as u64;
                if trailing_bytes > 1024 * 1024 || trailing[..n].iter().any(|byte| *byte != 0) {
                    return Err(io::Error::other("Sass tar has excessive or non-zero trailing data"));
                }
            }
            if tar.limit() == 0 {
                return Err(io::Error::other("Sass tar exceeds its decompressed stream limit"));
            }
            break;
        }
        entries += 1;
        if entries > MAX_ARCHIVE_ENTRIES { return Err(io::Error::other("Sass archive has too many entries")); }
        let stored_checksum = tar_octal(&header[148..156])?;
        let checksum: u64 = header.iter().enumerate().map(|(i, b)| if (148..156).contains(&i) { 32 } else { *b as u64 }).sum();
        if checksum != stored_checksum { return Err(io::Error::other("Sass tar header checksum mismatch")); }
        let name = read_tar_string(&header[..100])?;
        let prefix = read_tar_string(&header[345..500])?;
        let name = if prefix.is_empty() { name } else { format!("{prefix}/{name}") };
        if !valid_member_path(name.trim_end_matches('/')) { return Err(io::Error::other("Sass tar contains an unsafe path")); }
        let size = tar_octal(&header[124..136])?;
        let kind = header[156];
        if kind != 0 && kind != b'0' && kind != b'5' {
            return Err(io::Error::other("Sass tar contains a link or unsupported entry"));
        }
        if kind == b'5' || (kind == 0 && size == 0) {
            if kind == b'5' && size != 0 { return Err(io::Error::other("Sass tar directory has data")); }
        } else {
            expanded = expanded.checked_add(size).ok_or_else(|| io::Error::other("Sass expansion size overflow"))?;
            if expanded > MAX_EXPANDED_BYTES { return Err(io::Error::other("Sass archive expansion exceeds its limit")); }
            let mut remaining = size;
            if let Some((path, expected, hash)) = member_lookup(pin, &name) {
                let slot = target_files(pin).iter().position(|(member, _, _)| *member == path).unwrap();
                if found[slot] || size != expected { return Err(io::Error::other("Sass tar member is duplicated or has an invalid size")); }
                let mut bounded = (&mut tar).take(size);
                write_member(&mut bounded, &destination.join(path), expected, hash)?;
                remaining = size.saturating_sub(expected);
                found[slot] = true;
            }
            io::copy(&mut (&mut tar).take(remaining), &mut io::sink())?;
        }
        let padding = (512 - (size % 512)) % 512;
        if padding > 0 { io::copy(&mut (&mut tar).take(padding), &mut io::sink())?; }
    }
    if found.into_iter().any(|value| !value) { return Err(io::Error::other("Sass tar is missing a required member")); }
    Ok(())
}

fn extract_archive(archive: &Path, destination: &Path, pin: &SassTarget) -> io::Result<()> {
    match pin.archive_format.as_str() {
        "zip" => extract_zip(archive, destination, pin),
        "tar.gz" => extract_tar_gz(archive, destination, pin),
        _ => Err(io::Error::other("unsupported Sass archive format")),
    }
}

fn verify_tree(root: &Path, version: &str, key: &str, pin: &SassTarget) -> io::Result<()> {
    for (relative, size, hash) in target_files(pin) { hash_file(&root.join(relative), size, hash)?; }
    verify_runtime_mode(&root.join(&pin.runtime_path))?;
    verify_activation(root, version, key, pin)
}

fn verify_runtime_mode(path: &Path) -> io::Result<()> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if fs::metadata(path)?.permissions().mode() & 0o111 == 0 {
            return Err(io::Error::other("Sass runtime is not executable"));
        }
    }
    Ok(())
}

fn activate_runtime_mode(path: &Path) -> io::Result<()> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(path, fs::Permissions::from_mode(0o700))?;
    }
    Ok(())
}

/// Return an installed verified compiler, provisioning only the current host target.
fn ensure_sass_at(
    parent: &Path, key: &str, version: &str, pin: &SassTarget, offline: bool,
    download: impl FnOnce(&SassTarget, &Path) -> Result<(), YamPdfError>,
) -> Result<PathBuf, YamPdfError> {
    let root = cache_root(parent, version, key);
    let runtime = root.join(&pin.runtime_path);
    ensure_private_directory(parent).map_err(|error| YamPdfError::new(
        IO_ERROR, "styles", format!("Sass cache directory is unsafe; use a user-owned cache or repair its permissions: {error}"),
    ))?;
    if let Some(version_root) = root.parent() {
        secure_existing_private_directory(version_root).map_err(|error| YamPdfError::new(
            IO_ERROR, "styles", format!("Sass cache directory is unsafe; use a user-owned cache or repair its permissions: {error}"),
        ))?;
    }
    secure_existing_private_directory(&root).map_err(|error| YamPdfError::new(
        IO_ERROR, "styles", format!("Sass cache directory is unsafe; use a user-owned cache or repair its permissions: {error}"),
    ))?;
    if verify_tree(&root, version, key, pin).is_ok() { return Ok(runtime); }
    let lock_directory = parent.join(".locks");
    ensure_private_directory(&lock_directory).map_err(|error| YamPdfError::new(
        IO_ERROR, "styles", format!("Sass lock path is unsafe; remove symlinks or use a user-owned cache: {error}"),
    ))?;
    let sass_lock_directory = lock_directory.join("sass");
    ensure_private_directory(&sass_lock_directory).map_err(|error| YamPdfError::new(
        IO_ERROR, "styles", format!("Sass lock path is unsafe; remove symlinks or use a user-owned cache: {error}"),
    ))?;
    let _lock = crate::engine::engine_manager_service::acquire_provision_lock(&sass_lock_directory)
        .map_err(|error| YamPdfError::new(IO_ERROR, "styles", format!("Sass provisioning lock: {error}")))?;
    if verify_tree(&root, version, key, pin).is_ok() { return Ok(runtime); }
    if offline { return Err(sass_error("offline policy: no verified Sass compiler is provisioned")); }
    let staging = parent.join(format!(".tmp-sass-{}-{}", std::process::id(), key));
    let _ = fs::remove_dir_all(&staging);
    ensure_private_directory(&staging).map_err(|error| YamPdfError::new(IO_ERROR, "styles", format!("Sass staging directory: {error}")))?;
    let result = (|| -> Result<(), YamPdfError> {
        let archive = staging.join("archive");
        download(pin, &archive)?;
        let extract = staging.join("extract");
        ensure_private_directory(&extract).map_err(|error| YamPdfError::new(IO_ERROR, "styles", format!("Sass extraction directory: {error}")))?;
        extract_archive(&archive, &extract, pin).map_err(|error| YamPdfError::new(SECURITY_POLICY, "styles", format!("unsafe or invalid Sass archive: {error}")))?;
        activate_runtime_mode(&extract.join(&pin.runtime_path)).map_err(|error| YamPdfError::new(IO_ERROR, "styles", format!("Sass runtime permissions: {error}")))?;
        let activation = Activation {
            version: version.to_string(), target: key.to_string(), archive_sha256: pin.archive_sha256.clone(),
            runtime_sha256: pin.runtime_sha256.clone(), snapshot_sha256: pin.snapshot_sha256.clone(), license_sha256: pin.license_sha256.clone(),
        };
        fs::write(activation_path(&extract), serde_json::to_vec(&activation).unwrap())
            .map_err(|error| YamPdfError::new(IO_ERROR, "styles", format!("Sass activation record: {error}")))?;
        verify_tree(&extract, version, key, pin).map_err(|error| YamPdfError::new(SECURITY_POLICY, "styles", format!("Sass extracted tree failed verification: {error}")))?;
        if root.exists() {
            let corrupt = root.with_extension(format!("invalid-{}", std::process::id()));
            let _ = fs::remove_dir_all(&corrupt);
            fs::rename(&root, &corrupt).map_err(|error| YamPdfError::new(IO_ERROR, "styles", format!("Sass cache quarantine: {error}")))?;
        }
        if let Some(parent) = root.parent() {
            ensure_private_directory(parent).map_err(|error| YamPdfError::new(IO_ERROR, "styles", format!("Sass cache parent: {error}")))?;
        }
        fs::rename(&extract, &root).map_err(|error| YamPdfError::new(IO_ERROR, "styles", format!("Sass activation: {error}")))?;
        Ok(())
    })();
    let _ = fs::remove_dir_all(&staging);
    result?;
    Ok(runtime)
}

pub(crate) fn ensure_sass(offline: bool) -> Result<PathBuf, YamPdfError> {
    let key = host_target_key().ok_or_else(|| YamPdfError::new(
        UNSUPPORTED_PLATFORM, "styles", "no verified Dart Sass target exists for this OS and ABI",
    ))?;
    let pin = target(key).expect("host Sass target key must exist in the manifest");
    let parent = user_cache_root().ok_or_else(|| sass_error("cannot locate the per-user Sass cache directory"))?;
    ensure_sass_at(&parent, key, &manifest().version, pin, offline, download_archive)
}

#[cfg(test)]
mod archive_tests {
    use super::*;
    use flate2::write::GzEncoder;
    use flate2::Compression;
    use std::fs::File;
    use std::time::Duration;

    fn fixture_target() -> (SassTarget, [&'static [u8]; 3]) {
        let members: [&[u8]; 3] = [b"runtime", b"snapshot", b"license"];
        let hashes = members.map(|bytes| hex(&Sha256::digest(bytes)));
        (SassTarget {
            url: String::new(), archive_format: "tar.gz".into(), archive_bytes: 0,
            archive_sha256: String::new(), runtime_path: "dart-sass/src/dart".into(),
            runtime_bytes: members[0].len() as u64, runtime_sha256: hashes[0].clone(),
            snapshot_path: "dart-sass/src/sass.snapshot".into(), snapshot_bytes: members[1].len() as u64,
            snapshot_sha256: hashes[1].clone(), license_path: "dart-sass/src/LICENSE".into(),
            license_bytes: members[2].len() as u64, license_sha256: hashes[2].clone(),
        }, members)
    }

    fn write_octal(field: &mut [u8], value: u64) {
        let text = format!("{:0width$o}\0", value, width = field.len() - 1);
        field.copy_from_slice(text.as_bytes());
    }

    fn tar_entry(name: &str, data: &[u8], kind: u8) -> Vec<u8> {
        let mut header = [0u8; 512];
        header[..name.len()].copy_from_slice(name.as_bytes());
        write_octal(&mut header[100..108], 0o644);
        write_octal(&mut header[108..116], 0);
        write_octal(&mut header[116..124], 0);
        write_octal(&mut header[124..136], data.len() as u64);
        write_octal(&mut header[136..148], 0);
        header[148..156].fill(b' ');
        header[156] = kind;
        header[257..263].copy_from_slice(b"ustar\0");
        header[263..265].copy_from_slice(b"00");
        let sum: u64 = header.iter().map(|b| *b as u64).sum();
        let checksum = format!("{:06o}\0 ", sum);
        header[148..156].copy_from_slice(checksum.as_bytes());
        let mut result = header.to_vec();
        result.extend_from_slice(data);
        let padding = (512 - (data.len() % 512)) % 512;
        result.resize(result.len() + padding, 0);
        result
    }

    fn temp() -> crate::io::process_guard::TempDir {
        crate::io::process_guard::TempDir::create(&std::env::temp_dir(), "sass-archive-spec-").unwrap()
    }

    fn gzip(path: &Path, bytes: &[u8]) {
        let file = File::create(path).unwrap();
        let mut encoder = GzEncoder::new(file, Compression::default());
        encoder.write_all(bytes).unwrap();
        encoder.finish().unwrap();
    }

    #[test]
    #[cfg(all(unix, not(target_os = "macos")))]
    fn configured_cache_requires_an_absolute_xdg_path() {
        let home = PathBuf::from("/home/consumer");
        assert_eq!(
            unix_cache_base(Some(PathBuf::from("/cache/configured")), None),
            Some(PathBuf::from("/cache/configured")),
        );
        for xdg in [None, Some(PathBuf::new()), Some(PathBuf::from("relative"))] {
            assert_eq!(unix_cache_base(xdg, Some(home.clone())), Some(home.join(".cache")));
        }
        assert_eq!(unix_cache_base(Some(PathBuf::from("relative")), None), None);
    }

    #[test]
    fn activation_records_reject_oversized_and_non_regular_entries() {
        let temp = temp();
        let path = activation_path(temp.path());
        File::create(&path).unwrap().set_len(MAX_ACTIVATION_BYTES + 1).unwrap();
        assert!(read_activation(&path).unwrap_err().to_string().contains("unexpected type or size"));
        fs::remove_file(&path).unwrap();
        fs::create_dir(&path).unwrap();
        assert!(read_activation(&path).unwrap_err().to_string().contains("unexpected type or size"));
    }

    #[test]
    #[cfg(any(unix, windows))]
    fn activation_records_reject_symlinks_to_regular_files() {
        let temp = temp();
        let (pin, _) = fixture_target();
        let record = Activation {
            version: "test-version".into(),
            target: "synthetic".into(),
            archive_sha256: pin.archive_sha256,
            runtime_sha256: pin.runtime_sha256,
            snapshot_sha256: pin.snapshot_sha256,
            license_sha256: pin.license_sha256,
        };
        let target = temp.path().join("regular-record.json");
        fs::write(&target, serde_json::to_vec(&record).unwrap()).unwrap();
        assert_eq!(read_activation(&target).unwrap().target, "synthetic");
        let path = activation_path(temp.path());
        #[cfg(unix)]
        std::os::unix::fs::symlink(&target, &path).unwrap();
        #[cfg(windows)]
        if let Err(error) = std::os::windows::fs::symlink_file(&target, &path) {
            if error.raw_os_error() == Some(1314) {
                eprintln!("Windows fixture skipped: symlink creation requires Developer Mode or the create-symlink privilege");
                return;
            }
            panic!("cannot create activation symlink fixture: {error}");
        }
        assert!(read_activation(&path).unwrap_err().to_string().contains("unexpected type or size"));
        assert!(open_activation(&path).is_err(), "opening after the initial metadata check must also reject the link");
    }

    #[test]
    fn tar_octal_fields_are_bounded_and_parsed() {
        assert_eq!(tar_octal(b"0000010\0 ").unwrap(), 8);
        assert!(tar_octal(b"../../x\0").is_err());
    }

    #[test]
    fn member_paths_reject_absolute_and_parent_components() {
        assert!(!valid_member_path("/dart-sass/src/dart"));
        assert!(!valid_member_path("dart-sass/../outside"));
        assert!(valid_member_path("dart-sass/src/dart"));
    }

    #[test]
    fn tar_gz_extracts_only_verified_regular_members() {
        let (pin, members) = fixture_target();
        let temp = temp();
        let archive = temp.path().join("sass.tar.gz");
        let mut bytes = Vec::new();
        for (path, data) in [(&pin.runtime_path, members[0]), (&pin.snapshot_path, members[1]), (&pin.license_path, members[2])] {
            bytes.extend(tar_entry(path, data, b'0'));
        }
        bytes.extend([0; 1024]);
        gzip(&archive, &bytes);
        let out = temp.path().join("out");
        fs::create_dir(&out).unwrap();
        extract_tar_gz(&archive, &out, &pin).unwrap();
        for (path, size, hash) in target_files(&pin) { hash_file(&out.join(path), size, hash).unwrap(); }
        assert_eq!(fs::read_dir(out.join("dart-sass/src")).unwrap().count(), 3);
    }

    #[test]
    fn tar_gz_rejects_links_and_missing_required_members() {
        let (pin, members) = fixture_target();
        let temp = temp();
        let archive = temp.path().join("link.tar.gz");
        let mut bytes = tar_entry("dart-sass/src/dart", members[0], b'2');
        bytes.extend([0; 1024]);
        gzip(&archive, &bytes);
        let out = temp.path().join("out");
        fs::create_dir(&out).unwrap();
        assert!(extract_tar_gz(&archive, &out, &pin).is_err());

        let archive = temp.path().join("missing.tar.gz");
        let mut bytes = tar_entry(&pin.runtime_path, members[0], b'0');
        bytes.extend([0; 1024]);
        gzip(&archive, &bytes);
        assert!(extract_tar_gz(&archive, &out, &pin).is_err());
    }

    #[test]
    fn tar_gz_rejects_escaping_paths_wrong_hashes_and_expansion_overflow() {
        let (pin, members) = fixture_target();
        let temp = temp();
        let out = temp.path().join("out");
        fs::create_dir(&out).unwrap();

        let archive = temp.path().join("escape.tar.gz");
        let mut bytes = tar_entry("../outside", b"bad", b'0');
        bytes.extend([0; 1024]);
        gzip(&archive, &bytes);
        assert!(extract_tar_gz(&archive, &out, &pin).is_err());

        let archive = temp.path().join("hash.tar.gz");
        let mut bytes = Vec::new();
        bytes.extend(tar_entry(&pin.runtime_path, b"runtimx", b'0'));
        bytes.extend(tar_entry(&pin.snapshot_path, members[1], b'0'));
        bytes.extend(tar_entry(&pin.license_path, members[2], b'0'));
        bytes.extend([0; 1024]);
        gzip(&archive, &bytes);
        assert!(extract_tar_gz(&archive, &out, &pin).is_err());

        let archive = temp.path().join("expansion.tar.gz");
        let oversized = vec![b'x'; MAX_EXPANDED_BYTES as usize + 1];
        let mut bytes = tar_entry("dart-sass/unneeded", &oversized, b'0');
        bytes.extend([0; 1024]);
        gzip(&archive, &bytes);
        assert!(extract_tar_gz(&archive, &out, &pin).is_err());
    }

    #[test]
    fn zip_extracts_required_regular_members_and_rejects_symlinks() {
        let (mut pin, members) = fixture_target();
        pin.archive_format = "zip".into();
        let temp = temp();
        let archive = temp.path().join("sass.zip");
        let file = File::create(&archive).unwrap();
        let mut writer = zip::ZipWriter::new(file);
        let options = zip::write::SimpleFileOptions::default();
        for (path, data) in [(&pin.runtime_path, members[0]), (&pin.snapshot_path, members[1]), (&pin.license_path, members[2])] {
            writer.start_file(path, options).unwrap();
            writer.write_all(data).unwrap();
        }
        writer.finish().unwrap();
        let out = temp.path().join("zip-out");
        fs::create_dir(&out).unwrap();
        extract_zip(&archive, &out, &pin).unwrap();
        for (path, size, hash) in target_files(&pin) { hash_file(&out.join(path), size, hash).unwrap(); }

        let bad = temp.path().join("symlink.zip");
        let file = File::create(&bad).unwrap();
        let mut writer = zip::ZipWriter::new(file);
        writer.start_file("dart-sass/src/dart", options.unix_permissions(0o120777)).unwrap();
        writer.write_all(members[0]).unwrap();
        writer.finish().unwrap();
        assert!(extract_zip(&bad, &temp.path().join("symlink-out"), &pin).is_err());
    }

    #[test]
    fn offline_cache_miss_never_calls_the_downloader() {
        let (pin, _) = fixture_target();
        let temp = temp();
        let mut calls = 0;
        let result = ensure_sass_at(temp.path(), "synthetic", "test-version", &pin, true, |_, _| {
            calls += 1;
            Err(sass_error("unexpected download"))
        });
        assert!(result.unwrap_err().message.contains("offline policy"));
        assert_eq!(calls, 0);
    }

    #[test]
    #[cfg(unix)]
    fn existing_user_owned_cache_directories_are_repaired_to_private_mode() {
        use std::os::unix::fs::PermissionsExt;
        let temp = temp();
        let cache = temp.path().join("existing-cache");
        fs::create_dir(&cache).unwrap();
        fs::set_permissions(&cache, fs::Permissions::from_mode(0o755)).unwrap();
        ensure_private_directory(&cache).unwrap();
        assert_eq!(fs::metadata(&cache).unwrap().permissions().mode() & 0o777, 0o700);
        fs::set_permissions(&cache, fs::Permissions::from_mode(0o000)).unwrap();
        ensure_private_directory(&cache).unwrap();
        assert_eq!(fs::metadata(&cache).unwrap().permissions().mode() & 0o777, 0o700);
    }

    #[test]
    #[cfg(unix)]
    fn symlinked_locks_directory_is_rejected_before_lock_creation() {
        use std::os::unix::fs::symlink;
        let (pin, _) = fixture_target();
        let temp = temp();
        let parent = temp.path().join("cache/yampdf/sass");
        ensure_private_directory(&parent).unwrap();
        let external = temp.path().join("external-lock-target");
        fs::create_dir(&external).unwrap();
        symlink(&external, parent.join(".locks")).unwrap();

        let error = ensure_sass_at(&parent, "symlink-lock", "test-version", &pin, true, |_, _| {
            panic!("a lock path with a symlink must be refused before provisioning")
        }).unwrap_err();
        assert!(error.message.contains("Sass lock path is unsafe"), "{}", error.message);
        assert!(!external.join(".provision.lock").exists());
        assert!(!external.join(".lock").exists());
    }

    #[test]
    fn synthetic_archive_activates_atomically_reuses_and_rejects_corruption() {
        let (mut pin, members) = fixture_target();
        pin.archive_format = "tar.gz".into();
        let temp = temp();
        let mut calls = 0;
        let downloader = |_: &SassTarget, archive: &Path| {
            calls += 1;
            let mut bytes = Vec::new();
            for (path, data) in [(&pin.runtime_path, members[0]), (&pin.snapshot_path, members[1]), (&pin.license_path, members[2])] {
                bytes.extend(tar_entry(path, data, b'0'));
            }
            bytes.extend([0; 1024]);
            gzip(archive, &bytes);
            Ok(())
        };
        let runtime = ensure_sass_at(temp.path(), "synthetic", "test-version", &pin, false, downloader).unwrap();
        assert!(runtime.is_file());
        assert_eq!(calls, 1);
        let second = ensure_sass_at(temp.path(), "synthetic", "test-version", &pin, false, |_, _| {
            panic!("a verified cache hit must not download")
        }).unwrap();
        assert_eq!(second, runtime);
        fs::write(&runtime, b"corrupt").unwrap();
        assert!(ensure_sass_at(temp.path(), "synthetic", "test-version", &pin, true, |_, _| {
            panic!("offline corruption must fail closed without downloading")
        }).is_err());
    }

    #[test]
    fn concurrent_first_use_downloads_once() {
        use std::sync::atomic::{AtomicUsize, Ordering};
        use std::sync::Arc;
        let (mut pin, members) = fixture_target();
        pin.archive_format = "tar.gz".into();
        let temp = temp();
        let parent = temp.path().join("cache/yampdf/sass");
        let calls = Arc::new(AtomicUsize::new(0));
        let mut threads = Vec::new();
        for _ in 0..2 {
            let pin = pin.clone();
            let parent = parent.clone();
            let calls = calls.clone();
            threads.push(std::thread::spawn(move || {
                ensure_sass_at(&parent, "concurrent", "test-version", &pin, false, |_, archive| {
                    calls.fetch_add(1, Ordering::SeqCst);
                    std::thread::sleep(Duration::from_millis(30));
                    let mut bytes = Vec::new();
                    for (path, data) in [(&pin.runtime_path, members[0]), (&pin.snapshot_path, members[1]), (&pin.license_path, members[2])] {
                        bytes.extend(tar_entry(path, data, b'0'));
                    }
                    bytes.extend([0; 1024]);
                    gzip(archive, &bytes);
                    Ok(())
                }).unwrap()
            }));
        }
        for thread in threads { assert!(thread.join().unwrap().is_file()); }
        assert_eq!(calls.load(Ordering::SeqCst), 1);
    }
}
