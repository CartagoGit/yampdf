//! Styles compiler — REAL preprocessors, never hand-parsed CSS.
//! css passes verbatim; scss/sass compile through Dart Sass in the ONE toolbox
//! image via the bun sass-docker.script.ts wrapper. Ordered sheets, explicit baseDir,
//! staging inside the repo cache (container sees /work), stable codes.

use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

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

/// The compiler program: the toolbox wrapper by default.
/// `YAMPDF_SASS_COMPILER` names a program to run INSTEAD — the seam a spec
/// uses to prove the deadline with a compiler that never answers.
fn compiler(root: &Path) -> (String, Vec<String>) {
    if let Ok(program) = std::env::var("YAMPDF_SASS_COMPILER") {
        if !program.trim().is_empty() {
            return (program, Vec::new());
        }
    }
    ("bun".to_string(), vec![root.join("tools/scripts/toolbox/sass-docker.script.ts").display().to_string()])
}

fn stamp() -> String {
    format!("{:x}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos())
}

fn stage_dir(prefix: &str) -> Result<TempDir, YamPdfError> {
    let base = package_home().join(".cache/yampdf/styles");
    TempDir::create(&base, &format!("{prefix}{}", stamp()))
        .map_err(|e| YamPdfError::new(COMPILE_FAILED, "styles", format!("stage mkdir: {e}")))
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
    let mut args: Vec<String> = Vec::new();
    // The staging directory is OWNED: it is removed when the scope ends,
    // whether the work succeeded or failed. The directory was created
    // BEFORE the read that can fail, so the failure used to leave it behind.
    let mut staging: Option<TempDir> = None;
    let result = (|| -> Result<String, YamPdfError> {
        let input: PathBuf = if let Some(content) = &style.content {
            let st = stage_dir("inline-")?;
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
                let st = stage_dir("file-")?;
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
        let (program, prefix) = compiler(&root);
        // The compiler is started in its OWN PROCESS GROUP: killing the
        // process that was started does not stop its descendants (docker,
        // the compiler itself), and a descendant that holds the pipes open
        // keeps the reader threads blocked forever. The GROUP is killed.
        let mut guard = ProcessGuard::start(&program, &[prefix, args].concat(), Stdio::null())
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