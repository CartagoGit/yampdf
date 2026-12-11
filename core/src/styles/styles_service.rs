//! Styles compiler — REAL preprocessors, never hand-parsed CSS.
//! CSS passes verbatim. Sass uses an explicit compiler, the verified installed
//! Dart Sass bundle, or the development toolbox. Both transports preserve sheet
//! order, base directories and diagnostics.

use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::{Duration, Instant};

use serde::Deserialize;
use sha2::{Digest, Sha256};

use crate::engine::engine_service::package_home;
use crate::contract::errors_constant::{YamPdfError, COMPILE_FAILED, RESOURCE_MISSING, UNSUPPORTED_CAPABILITY};
use crate::contract::job_contract::StyleSpec;
use crate::io::process_guard::{ProcessGuard, TempDir};

/// The compiler's own deadline. A compiler that never answers is refused
/// instead of holding the caller forever.
const COMPILER_TIMEOUT_MS: u64 = 30_000;

/// The deadline the compiler is given. `YAMPDF_SASS_TIMEOUT_MS` shortens it:
/// the seam a spec uses to prove the deadline without waiting half a minute.
fn compiler_timeout_ms() -> u64 {
    match std::env::var("YAMPDF_SASS_TIMEOUT_MS") {
        Ok(v) => v.trim().parse::<u64>().ok().filter(|n| *n > 0).unwrap_or(COMPILER_TIMEOUT_MS),
        Err(_) => COMPILER_TIMEOUT_MS,
    }
}

const NATIVE_SASS_PATH: &str = "runtime/dart-sass/src";
const SASS_PIN: &str = include_str!("../../toolchain/dart-sass-linux-x64.json");
const MAX_NATIVE_FILE_BYTES: u64 = 16 * 1024 * 1024;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SassPin {
    dart_sha256: String,
    snapshot_sha256: String,
}

struct Compiler {
    program: String,
    prefix: Vec<String>,
    stage_root: PathBuf,
}

fn compiler_error(message: impl Into<String>) -> YamPdfError {
    YamPdfError::new(COMPILE_FAILED, "styles", message)
}

fn verify_sass_file(path: &Path, expected: &str, name: &str) -> Result<(), YamPdfError> {
    let bad_file = || compiler_error(format!("packaged Sass {name} is missing or invalid"));
    let metadata = fs::symlink_metadata(path).map_err(|_| bad_file())?;
    if !metadata.is_file() || metadata.len() > MAX_NATIVE_FILE_BYTES {
        return Err(bad_file());
    }
    let mut reader = File::open(path)
        .map_err(|_| bad_file())?
        .take(MAX_NATIVE_FILE_BYTES + 1);
    let mut hasher = Sha256::new();
    let mut bytes = 0u64;
    let mut buffer = [0; 65_536];
    loop {
        let read = reader.read(&mut buffer).map_err(|_| bad_file())?;
        if read == 0 { break; }
        hasher.update(&buffer[..read]);
        bytes += read as u64;
    }
    let digest: String = hasher.finalize().iter().map(|byte| format!("{byte:02x}")).collect();
    if bytes != metadata.len() || digest != expected {
        return Err(bad_file());
    }
    Ok(())
}

fn compiler(root: &Path) -> Result<Compiler, YamPdfError> {
    let development = root.join(".git").exists();
    let development_stage = root.join(".cache/yampdf/styles");
    if let Ok(program) = std::env::var("YAMPDF_SASS_COMPILER") {
        if !program.trim().is_empty() {
            let stage_root = if development { development_stage } else { std::env::temp_dir() };
            return Ok(Compiler { program, prefix: Vec::new(), stage_root });
        }
    }

    let bundle = root.join(NATIVE_SASS_PATH);
    let native = if bundle.exists() {
        Some(bundle)
    } else {
        std::env::current_exe().ok().and_then(|path| {
            path.parent().map(|directory| directory.join(NATIVE_SASS_PATH))
        }).filter(|path| path.exists())
    };
    if let Some(native) = native {
        if !cfg!(all(target_os = "linux", target_arch = "x86_64")) {
            return Err(compiler_error("the packaged Sass compiler requires Linux x86_64"));
        }
        let pin: SassPin = serde_json::from_str(SASS_PIN)
            .map_err(|_| compiler_error("the packaged Sass integrity record is invalid"))?;
        let dart = native.join("dart");
        let snapshot = native.join("sass.snapshot");
        verify_sass_file(&dart, &pin.dart_sha256, "Dart runtime")?;
        verify_sass_file(&snapshot, &pin.snapshot_sha256, "snapshot")?;
        return Ok(Compiler {
            program: dart.to_string_lossy().into_owned(),
            prefix: vec![snapshot.to_string_lossy().into_owned()],
            stage_root: std::env::temp_dir(),
        });
    }

    let wrapper = root.join("tools/scripts/toolbox/sass-docker.script.ts");
    if !development || !wrapper.is_file() {
        return Err(compiler_error("packaged Sass is missing; the development toolbox is unavailable here"));
    }
    Ok(Compiler {
        program: "bun".into(),
        prefix: vec![wrapper.to_string_lossy().into_owned()],
        stage_root: development_stage,
    })
}

fn stage_dir(base: &Path, label: &str) -> Result<TempDir, YamPdfError> {
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH)
        .map_err(|error| compiler_error(format!("stage clock: {error}")))?.as_nanos();
    TempDir::create(base, &format!("yampdf-sass-{label}-{stamp:x}"))
        .map_err(|error| compiler_error(format!("stage mkdir: {error}")))
}

fn resolve_style(file: &str, base_dir: Option<&str>) -> PathBuf {
    let p = Path::new(file);
    if p.is_absolute() { return p.to_path_buf(); }
    match base_dir {
        Some(b) => Path::new(b).join(p),
        None => std::env::current_dir().unwrap_or_default().join(p),
    }
}

/// Compile one stylesheet to CSS text (css verbatim; scss/sass via Dart Sass).
pub fn compile_style(style: &StyleSpec, base_dir: Option<&str>) -> Result<String, YamPdfError> {
    let op = "styles";
    let root = package_home();
    if style.kind == "css" {
        if let Some(c) = &style.content { return Ok(c.clone()); }
        let p = resolve_style(style.file.as_deref().unwrap_or(""), base_dir);
        return std::fs::read_to_string(&p)
            .map_err(|_| YamPdfError::new(RESOURCE_MISSING, op, format!("stylesheet not found: {}", style.file.as_deref().unwrap_or(""))));
    }
    if style.kind != "scss" && style.kind != "sass" {
        return Err(YamPdfError::new(UNSUPPORTED_CAPABILITY, op, format!("style type {} needs a registered plugin", style.kind)));
    }
    let Compiler { program, prefix: mut args, stage_root } = compiler(&root)?;
    // The staging directory is OWNED: it is removed when the scope ends,
    // whether the work succeeded or failed. The directory was created
    // BEFORE the read that can fail, so the failure used to leave it behind.
    let mut staging: Option<TempDir> = None;
    let result = (|| -> Result<String, YamPdfError> {
        let input: PathBuf = if let Some(content) = &style.content {
            let st = stage_dir(&stage_root, "inline")?;
            let ext = if style.kind == "sass" { ".sass" } else { ".scss" };
            let p = st.path().join(format!("inline{ext}"));
            std::fs::write(&p, content).map_err(|e| YamPdfError::new(COMPILE_FAILED, op, format!("stage write: {e}")))?;
            staging = Some(st);
            p
        } else {
            let p = resolve_style(style.file.as_deref().unwrap_or(""), base_dir);
            if !p.starts_with(&root) {
                // external file: stage a copy + sibling partials under the cache.
                // The file is READ, never unwrapped: a file that cannot be read
                // — a directory in its place, a file without permissions, a
                // file that vanished — is a COMPILE_FAILED error, never a
                // panic that takes the caller of the library down with it.
                let st = stage_dir(&stage_root, "file")?;
                // The directory is owned BEFORE the read that can fail: a
                // stylesheet that cannot be read leaves NO directory behind.
                staging = Some(st);
                let st = staging.as_ref().expect("the staging is owned");
                let name = p.file_name().ok_or_else(|| {
                    YamPdfError::new(COMPILE_FAILED, op, format!("stylesheet has no file name: {}", p.display()))
                })?;
                let staged = st.path().join(name);
                let content = std::fs::read(&p).map_err(|e| {
                    YamPdfError::new(COMPILE_FAILED, op, format!("stylesheet cannot be read: {}: {e}", p.display()))
                })?;
                std::fs::write(&staged, content)
                    .map_err(|e| YamPdfError::new(COMPILE_FAILED, op, format!("stage copy: {e}")))?;
                if let Some(src_dir) = p.parent() {
                    if let Ok(entries) = std::fs::read_dir(src_dir) {
                        for e in entries.flatten() {
                            let name = e.file_name().to_string_lossy().to_string();
                            if name.starts_with('_') && (name.ends_with(".scss") || name.ends_with(".sass") || name.ends_with(".css")) {
                                let _ = std::fs::copy(e.path(), st.path().join(&name));
                            }
                        }
                    }
                }
                staged
            } else { p }
        };
        args.push(input.to_string_lossy().to_string());
        let load_base = staging
            .as_ref()
            .map(|st| st.path().to_path_buf())
            .unwrap_or_else(|| {
                base_dir.map(PathBuf::from).unwrap_or_else(|| input.parent().map(Path::to_path_buf).unwrap_or_default())
            });
        args.push("--no-source-map".into());
        args.push(format!("--load-path={}", load_base.display()));
        if style.kind == "sass" { args.push("--indented".into()); }
        // The compiler runs with a DEADLINE of its own: a compiler that never
        // answers must not hold the caller forever. The render's deadline
        // cannot help here — the compile happens before the render starts.
        // The compiler is started in its OWN PROCESS GROUP: killing the
        // process that was started does not stop its descendants (docker,
        // the compiler itself), and a descendant that holds the pipes open
        // keeps the reader threads blocked forever. The GROUP is killed.
        let mut guard = ProcessGuard::start(&program, &args, Stdio::null())
            .map_err(|e| YamPdfError::new(COMPILE_FAILED, op, format!("sass spawn: {e}")))?;
        let child = guard.child_mut();
        // The pipes are drained WHILE the compiler runs: a compiler that fills
        // its output pipe would block on the write, and a wait that never sees
        // the exit would end as a timeout that never was.
        let out_pipe = child.stdout.take();
        let err_pipe = child.stderr.take();
        // The guard owns the process from here: the wait and the kill are
        // its own, and the group goes with it.
        let out_reader = std::thread::spawn(move || {
            let mut buf = Vec::new();
            if let Some(mut pipe) = out_pipe { let _ = pipe.read_to_end(&mut buf); }
            buf
        });
        let err_reader = std::thread::spawn(move || {
            let mut buf = Vec::new();
            if let Some(mut pipe) = err_pipe { let _ = pipe.read_to_end(&mut buf); }
            buf
        });
        let deadline = Instant::now() + Duration::from_millis(compiler_timeout_ms());
        let status = match guard.wait_until(deadline) {
            Some(status) => status,
            None => {
                // The deadline passed: the whole group is gone with the guard.
                return Err(YamPdfError::new(
                    COMPILE_FAILED,
                    op,
                    format!("sass compiler did not answer within {}ms (timeout)", compiler_timeout_ms()),
                ));
            }
        };
        let stdout = out_reader.join().unwrap_or_default();
        let stderr = err_reader.join().unwrap_or_default();
        if !status.success() {
            let detail = String::from_utf8_lossy(if stderr.is_empty() { &stdout } else { &stderr });
            let detail: String = detail.lines().take(4).collect::<Vec<_>>().join(" ").chars().take(300).collect();
            return Err(YamPdfError::new(COMPILE_FAILED, op, detail));
        }
        Ok(String::from_utf8_lossy(&stdout).to_string())
    })();
    // The staging guard removed the directory when it was dropped: the
    // directory was owned from the moment it was created, so the read that
    // failed could not leave it behind.
    drop(staging);
    result
}

/// Compile ordered sheets and concatenate (order preserved per contract).
pub fn compile_styles(styles: &[StyleSpec], base_dir: Option<&str>) -> Result<String, YamPdfError> {
    let mut out = String::new();
    for s in styles {
        out.push_str(&compile_style(s, base_dir)?);
        out.push('\n');
    }
    Ok(out)
}