//! Styles compiler — REAL preprocessors, never hand-parsed CSS.
//! CSS passes verbatim. Sass uses an explicit compiler, the verified installed
//! Dart Sass bundle, or the development toolbox. Both transports preserve sheet
//! order, base directories and diagnostics.

use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::Deserialize;
use sha2::{Digest, Sha256};

use crate::engine::engine_service::package_home;
use crate::contract::errors_constant::{YamPdfError, COMPILE_FAILED, RESOURCE_MISSING, UNSUPPORTED_CAPABILITY};
use crate::contract::job_contract::StyleSpec;
use crate::io::process_guard::{create_private_file, run_captured, TempDir};

/// The compiler's own deadline. A compiler that never answers is refused
/// instead of holding the caller forever.
const COMPILER_TIMEOUT_MS: u64 = 30_000;

/// The deadline the compiler is given. `YAMPDF_SASS_TIMEOUT_MS` shortens it:
/// the seam a spec uses to prove the deadline without waiting half a minute.
fn compiler_timeout_ms() -> u64 {
    match std::env::var("YAMPDF_SASS_TIMEOUT_MS") {
        Ok(v) => v.trim().parse::<u64>().ok().filter(|n| *n > 0).map(|n| n.min(COMPILER_TIMEOUT_MS)).unwrap_or(COMPILER_TIMEOUT_MS),
        Err(_) => COMPILER_TIMEOUT_MS,
    }
}

const NATIVE_SASS_PATH: &str = "runtime/dart-sass/src";
const SASS_PIN: &str = include_str!("../../toolchain/dart-sass-linux-x64.json");
const MAX_NATIVE_FILE_BYTES: u64 = 16 * 1024 * 1024;
const MAX_STAGED_BYTES: u64 = 64 * 1024 * 1024;
const MAX_STAGED_ENTRIES: usize = 16_384;
const MAX_SCANNED_ENTRIES: usize = 256 * 1024;
const MAX_STAGED_DEPTH: usize = 64;
const MAX_COMPILER_OUTPUT: usize = 16 * 1024 * 1024;
const MAX_COMPILER_DIAGNOSTICS: usize = 256 * 1024;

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

fn resolve_style(file: &str, base_dir: Option<&str>) -> PathBuf {
    let p = Path::new(file);
    if p.is_absolute() { return p.to_path_buf(); }
    match base_dir {
        Some(b) => Path::new(b).join(p),
        None => std::env::current_dir().unwrap_or_default().join(p),
    }
}

fn ensure_staged_directory(directory: &Path) -> io::Result<()> {
    if directory.is_dir() {
        return Ok(());
    }
    let parent = directory.parent().ok_or_else(|| io::Error::other("invalid Sass staging path"))?;
    ensure_staged_directory(parent)?;
    TempDir::create_private_directory(directory)
}

struct StagingBudget {
    scanned: usize,
    staged: usize,
    bytes: u64,
}

impl StagingBudget {
    fn copy(&mut self, source: &Path, destination: &Path) -> io::Result<()> {
        if self.staged >= MAX_STAGED_ENTRIES {
            return Err(io::Error::other("Sass staging exceeded its entry limit"));
        }
        let mut options = OpenOptions::new();
        options.read(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK);
        }
        let source = options.open(source)?;
        let metadata = source.metadata()?;
        if !metadata.is_file() {
            return Err(io::Error::other("stylesheet is not a regular file"));
        }
        let remaining = MAX_STAGED_BYTES - self.bytes;
        if metadata.len() > remaining {
            return Err(io::Error::other("Sass staging exceeded its byte limit"));
        }
        let parent = destination.parent().ok_or_else(|| io::Error::other("invalid Sass staging file"))?;
        ensure_staged_directory(parent)?;
        let copied = io::copy(&mut source.take(remaining + 1), &mut create_private_file(destination)?)?;
        if copied > remaining {
            return Err(io::Error::other("Sass staging exceeded its byte limit"));
        }
        self.staged += 1;
        self.bytes += copied;
        Ok(())
    }
}

fn stage_modules(
    source: &Path,
    destination: &Path,
    workspace: &Path,
    base: &Path,
    entry: Option<&Path>,
    depth: usize,
    budget: &mut StagingBudget,
) -> io::Result<()> {
    if depth > MAX_STAGED_DEPTH {
        return Err(io::Error::other("Sass staging exceeded its directory depth limit"));
    }
    for module in fs::read_dir(source)? {
        let module = module?;
        // Inspecting a directory entry costs metadata, while staging a
        // stylesheet also creates a private copy and charges its bytes.
        budget.scanned += 1;
        if budget.scanned > MAX_SCANNED_ENTRIES {
            return Err(io::Error::other("Sass staging exceeded its directory scan limit"));
        }
        let name = module.file_name();
        let kind = module.file_type()?;
        let path = module.path();
        if kind.is_dir() {
            // The input may contain the development cache. Its generated
            // staging directories are never stylesheet sources for this job.
            if name == ".git" || path == workspace || path == workspace.parent().unwrap_or(workspace) {
                continue;
            }
            stage_modules(&path, &destination.join(name), workspace, base, entry, depth + 1, budget)?;
        } else if entry != Some(path.as_path())
            && matches!(path.extension().and_then(|ext| ext.to_str()), Some("scss" | "sass" | "css"))
        {
            if kind.is_file() {
                budget.copy(&path, &destination.join(name))?;
            } else if kind.is_symlink() {
                // Preserve local file aliases without bringing external data
                // or an aliased directory hierarchy into the staging tree.
                if let Ok(target) = fs::canonicalize(&path) {
                    if target.starts_with(base) && target.is_file() && !target.starts_with(workspace) {
                        budget.copy(&target, &destination.join(name))?;
                    }
                }
            }
        }
    }
    Ok(())
}

fn stage_stylesheet(
    workspace: &Path, style: &StyleSpec, base_dir: Option<&Path>, source_file: Option<&Path>,
) -> io::Result<PathBuf> {
    let root = workspace.join("source");
    TempDir::create_private_directory(&root)?;
    let source_base = source_file.map(|file| {
        base_dir.filter(|base| file.starts_with(base)).or_else(|| file.parent())
    }).unwrap_or(base_dir);
    let mut budget = StagingBudget { scanned: 0, staged: 0, bytes: 0 };
    if let Some(content) = &style.content {
        budget.staged = 1;
        budget.bytes = content.len() as u64;
        if budget.bytes > MAX_STAGED_BYTES {
            return Err(io::Error::other("Sass staging exceeded its byte limit"));
        }
    }
    if let Some(base) = source_base {
        stage_modules(base, &root, workspace, base, source_file, 0, &mut budget)?;
    }
    if let Some(content) = &style.content {
        // Use the unique private workspace name so a user module called
        // inline.scss has the same resolution as in the caller's directory.
        let mut entry = root.join(workspace.file_name().unwrap_or_default());
        entry.set_extension(&style.kind);
        create_private_file(&entry)?.write_all(content.as_bytes())?;
        return Ok(entry);
    }
    let source = source_file.ok_or_else(|| io::Error::other("missing Sass source"))?;
    let relative = source_base.and_then(|base| source.strip_prefix(base).ok())
        .ok_or_else(|| io::Error::other("stylesheet has no source directory"))?;
    let entry = root.join(relative);
    budget.copy(source, &entry)?;
    Ok(entry)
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
    let source = if style.content.is_none() {
        let file = resolve_style(style.file.as_deref().unwrap_or(""), base_dir);
        Some(fs::canonicalize(&file).map_err(|error| {
            compiler_error(format!("stylesheet cannot be read: {}: {error}", file.display()))
        })?)
    } else {
        None
    };
    let base = base_dir.map(fs::canonicalize).transpose()
        .map_err(|error| compiler_error(format!("stylesheet base directory: {error}")))?;
    if let Some(file) = &source {
        if !fs::metadata(file).is_ok_and(|metadata| metadata.is_file()) {
            return Err(compiler_error("stylesheet is not a regular file"));
        }
        let requested = Path::new(style.file.as_deref().unwrap_or(""));
        if !requested.is_absolute() && base.as_ref().is_some_and(|base| !file.starts_with(base)) {
            return Err(compiler_error("stylesheet is outside the supplied base directory"));
        }
    }
    let canonical_root = fs::canonicalize(&root).unwrap_or(root);
    let staging;
    let (input, load_base) = if let Some(file) = source.as_ref().filter(|file| {
        file.starts_with(&canonical_root) && base.as_ref().is_none_or(|base| base.starts_with(&canonical_root))
    }) {
        let load_base = base.as_deref().or_else(|| file.parent()).unwrap_or(&canonical_root);
        (file.clone(), load_base.to_path_buf())
    } else {
        staging = TempDir::create(&stage_root, "yampdf-sass-")
            .map_err(|error| compiler_error(format!("stage mkdir: {error}")))?;
        let workspace = fs::canonicalize(staging.path())
            .map_err(|error| compiler_error(format!("stage path: {error}")))?;
        let input = stage_stylesheet(&workspace, style, base.as_deref(), source.as_deref())
            .map_err(|error| compiler_error(format!("stage stylesheet: {error}")))?;
        (input, workspace.join("source"))
    };
    args.push(input.to_string_lossy().into_owned());
    args.push("--no-source-map".into());
    args.push(format!("--load-path={}", load_base.display()));
    if style.kind == "sass" { args.push("--indented".into()); }
    let timeout = compiler_timeout_ms();
    let output = run_captured(
        &program, &args, Duration::from_millis(timeout),
        MAX_COMPILER_OUTPUT, MAX_COMPILER_DIAGNOSTICS,
    ).map_err(|error| {
        if error.kind() == io::ErrorKind::TimedOut {
            compiler_error(format!("sass compiler did not answer within {timeout}ms (timeout)"))
        } else {
            compiler_error(format!("sass compiler: {error}"))
        }
    })?;
    if !output.status.success() {
        let detail = String::from_utf8_lossy(if output.stderr.is_empty() { &output.stdout } else { &output.stderr });
        let detail: String = detail.lines().take(4).collect::<Vec<_>>().join(" ").chars().take(300).collect();
        return Err(compiler_error(detail));
    }
    Ok(String::from_utf8_lossy(&output.stdout).into_owned())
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
