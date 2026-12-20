//! Styles compiler — REAL preprocessors, never hand-parsed CSS.
//! Sass uses an explicit compiler, the verified installed Dart Sass bundle,
//! or the development toolbox. External CSS preserves its own resource origin
//! when it is snapshotted for Chromium.

use cssparser::{serialize_string, ParseError, Parser, Token};
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

use sha2::{Digest, Sha256};
use url::Url;

use crate::engine::engine_service::package_home;
use crate::contract::errors_constant::{YamPdfError, COMPILE_FAILED, IO_ERROR, RESOURCE_MISSING, UNSUPPORTED_CAPABILITY};
use crate::contract::job_contract::{
    enforce_render_source_bytes, enforce_render_stylesheet_count, render_source_limits, StyleSpec,
};
use crate::io::process_guard::{create_private_file, run_captured, TempDir};
use crate::io::source_reader_service::read_source;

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
const MAX_NATIVE_FILE_BYTES: u64 = 16 * 1024 * 1024;
const MAX_STAGED_BYTES: u64 = 64 * 1024 * 1024;
const MAX_STAGED_ENTRIES: usize = 16_384;
const MAX_SCANNED_ENTRIES: usize = 256 * 1024;
const MAX_STAGED_DEPTH: usize = 64;
const MAX_COMPILER_DIAGNOSTICS: usize = 256 * 1024;

struct Compiler {
    program: String,
    prefix: Vec<String>,
    stage_root: PathBuf,
}

fn compiler_error(message: impl Into<String>) -> YamPdfError {
    YamPdfError::new(COMPILE_FAILED, "styles", message)
}

fn is_safe_windows_component(component: &str) -> bool {
    if component.is_empty()
        || component.ends_with(['.', ' '])
        || component.contains(['<', '>', ':', '"', '|', '?', '*'])
    {
        return false;
    }

    let stem = component
        .split('.')
        .next()
        .unwrap_or_default()
        .trim_end_matches(['.', ' '])
        .to_ascii_uppercase();
    let fixed_device = matches!(
        stem.as_str(),
        "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$" | "CLOCK$"
    );
    let numbered_device = ["COM", "LPT"].into_iter().any(|prefix| {
        stem.strip_prefix(prefix).is_some_and(|number| {
            matches!(number, "¹" | "²" | "³")
                || (number.len() == 1 && matches!(number.as_bytes()[0], b'1'..=b'9'))
        })
    });
    !fixed_device && !numbered_device
}

fn has_safe_windows_components(path: &str) -> bool {
    let components: Vec<_> = path.split(['\\', '/']).collect();
    components
        .iter()
        .enumerate()
        .all(|(index, component)| {
            (component.is_empty() && index + 1 == components.len())
                || is_safe_windows_component(component)
        })
}

/// Dart's Windows path package treats Rust's verbatim canonical paths as an
/// invalid URI authority (`?`). Convert only supported absolute paths at the
/// process boundary; refuse components that would resolve differently after
/// removing the prefix. The original canonical paths remain in force for all
/// containment and filesystem checks.
fn normalize_dart_argument_path(path: &str) -> Result<String, &'static str> {
    let Some(rest) = path.strip_prefix(r"\\?\") else {
        if path.starts_with(r"\\.\") {
            return Err("Dart Sass does not accept Windows device paths");
        }
        return Ok(path.to_owned());
    };

    let bytes = rest.as_bytes();
    if bytes.len() >= 3
        && bytes[0].is_ascii_alphabetic()
        && bytes[1] == b':'
        && matches!(bytes[2], b'\\' | b'/')
    {
        if !has_safe_windows_components(&rest[3..]) {
            return Err("Dart Sass cannot safely use this extended Windows path component");
        }
        return Ok(rest.to_owned());
    }

    if rest.get(..4).is_some_and(|prefix| prefix.eq_ignore_ascii_case("UNC\\")) {
        let unc = &rest[4..];
        let mut components = unc.split(['\\', '/']);
        let server = components.next().unwrap_or_default();
        let share = components.next().unwrap_or_default();
        if server.is_empty() || share.is_empty() {
            return Err("Dart Sass cannot use an incomplete extended UNC path");
        }
        if !has_safe_windows_components(unc) {
            return Err("Dart Sass cannot safely use this extended Windows UNC component");
        }
        return Ok(format!(r"\\{unc}"));
    }

    Err("Dart Sass cannot use this extended Windows path namespace")
}

fn sass_argument_path(path: &Path) -> Result<String, YamPdfError> {
    let path = path.to_str().ok_or_else(|| compiler_error("Sass compiler path is not valid Unicode"))?;
    normalize_dart_argument_path(path).map_err(compiler_error)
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

fn compiler(root: &Path, offline: bool) -> Result<Compiler, YamPdfError> {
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
    if let Some(native) = native.filter(|_| {
        crate::styles::sass_toolchain::host_target_key() == Some("linux-x64-glibc")
    }) {
        // The current slim archive still bundles only the Linux x64 glibc
        // compiler. Its legacy package layout is retained while its pins are
        // projected from the central multi-target manifest.
        let pin = crate::styles::sass_toolchain::target("linux-x64-glibc")
            .expect("the checked-in Sass manifest must retain the slim Linux x64 target");
        let runtime_name = Path::new(&pin.runtime_path)
            .file_name()
            .expect("the Sass runtime path must name a file");
        let snapshot_name = Path::new(&pin.snapshot_path)
            .file_name()
            .expect("the Sass snapshot path must name a file");
        let dart = native.join(runtime_name);
        let snapshot = native.join(snapshot_name);
        verify_sass_file(&dart, &pin.runtime_sha256, "Dart runtime")?;
        verify_sass_file(&snapshot, &pin.snapshot_sha256, "snapshot")?;
        verify_sass_file(&native.join(Path::new(&pin.license_path).file_name().unwrap()), &pin.license_sha256, "license")?;
        return Ok(Compiler {
            program: dart.to_string_lossy().into_owned(),
            prefix: vec![snapshot.to_string_lossy().into_owned()],
            stage_root: std::env::temp_dir(),
        });
    }

    let offline = offline_requested(offline, std::env::var("YAMPDF_OFFLINE").ok().as_deref());
    let wrapper = root.join("tools/scripts/toolbox/sass-docker.script.ts");
    if development && !offline && wrapper.is_file() {
        return Ok(Compiler {
            program: "bun".into(), prefix: vec![wrapper.to_string_lossy().into_owned()],
            stage_root: development_stage,
        });
    }

    match crate::styles::sass_provision_service::ensure_sass(offline) {
        Ok(dart) => {
            let key = crate::styles::sass_toolchain::host_target_key()
                .expect("Sass provisioning returned a supported target");
            let pin = crate::styles::sass_toolchain::target(key).unwrap();
            let snapshot = dart.parent().unwrap().join(Path::new(&pin.snapshot_path).file_name().unwrap());
            verify_sass_file(&dart, &pin.runtime_sha256, "Dart runtime")?;
            verify_sass_file(&snapshot, &pin.snapshot_sha256, "snapshot")?;
            Ok(Compiler {
                program: dart.to_string_lossy().into_owned(),
                prefix: vec![snapshot.to_string_lossy().into_owned()],
                stage_root: std::env::temp_dir(),
            })
        }
        Err(error) => Err(error),
    }
}

fn offline_requested(explicit: bool, environment: Option<&str>) -> bool {
    explicit || environment.is_some_and(|value| matches!(value, "1" | "true" | "yes"))
}

fn resolve_style(file: &str, base_dir: Option<&str>) -> PathBuf {
    let p = Path::new(file);
    if p.is_absolute() { return p.to_path_buf(); }
    match base_dir {
        Some(b) => Path::new(b).join(p),
        None => std::env::current_dir().unwrap_or_default().join(p),
    }
}

#[derive(Default)]
pub(crate) struct StylesheetSourceBudget {
    used: usize,
}

impl StylesheetSourceBudget {
    fn remaining(&self) -> usize {
        let limits = render_source_limits();
        limits.stylesheet_bytes.min(limits.aggregate_stylesheet_bytes - self.used)
    }

    fn consume(&mut self, length: usize) -> Result<(), YamPdfError> {
        enforce_render_source_bytes(length, self.remaining(), "styles", "stylesheet source")?;
        self.used += length;
        Ok(())
    }
}

fn read_css_file(
    style: &StyleSpec, base_dir: Option<&str>, budget: &mut StylesheetSourceBudget,
) -> Result<(PathBuf, String), YamPdfError> {
    let file = style.file.as_deref().unwrap_or("");
    let path = resolve_style(file, base_dir);
    let css = read_source(&path, budget.remaining(), "styles", &format!("stylesheet file {file}"), RESOURCE_MISSING)?;
    budget.consume(css.len())?;
    Ok((path, css))
}

pub(crate) enum RenderStylesheet {
    Inline(String),
    External { url: Url, css: String },
}

pub(crate) fn prepare_render_stylesheet(
    style: &StyleSpec,
    base_dir: Option<&str>,
    engine_policy: &str,
    budget: &mut StylesheetSourceBudget,
) -> Result<RenderStylesheet, YamPdfError> {
    if style.kind != "css" || style.content.is_some() {
        return compile_style_with_policy(style, base_dir, engine_policy == "offline", budget).map(RenderStylesheet::Inline);
    }

    let (path, css) = read_css_file(style, base_dir, budget)?;
    let absolute = std::path::absolute(path)
        .map_err(|error| YamPdfError::new(IO_ERROR, "styles", format!("stylesheet path: {error}")))?;
    let base = Url::from_file_path(absolute)
        .map_err(|_| YamPdfError::new(IO_ERROR, "styles", "stylesheet path has no file URL"))?;
    Ok(RenderStylesheet::External { url: base, css })
}

/// A textual edit preserves every byte outside the selected URL tokens.
struct CssRebase<'a> {
    source: &'a str,
    base: &'a Url,
    output: String,
    copied_until: usize,
    limit: usize,
    exceeded: bool,
}

impl CssRebase<'_> {
    fn replace(&mut self, start: usize, end: usize, reference: &str, unquoted_url: bool) {
        let trimmed = reference.trim_matches(|character: char| character.is_ascii_whitespace());
        if trimmed.is_empty() || trimmed.starts_with('#') || trimmed.starts_with("//")
            || Url::parse(reference).is_ok()
        {
            return;
        }
        let Ok(resolved) = self.base.join(reference) else { return };
        let prefix = &self.source[self.copied_until..start];
        let mut replacement = String::new();
        if unquoted_url { replacement.push_str("url("); }
        serialize_string(resolved.as_str(), &mut replacement).expect("String writes cannot fail");
        if unquoted_url { replacement.push(')'); }
        if self.output.len() + prefix.len() + replacement.len() > self.limit {
            self.exceeded = true;
            return;
        }
        self.output.push_str(prefix);
        self.output.push_str(&replacement);
        self.copied_until = end;
    }
}

// Bound recursive block traversal independently from stylesheet length.
const MAX_CSS_REBASE_DEPTH: u8 = 128;

pub(crate) fn rebase_stylesheet(css: String, base: &Url, limit: usize) -> Result<String, YamPdfError> {
    let mut rebase = CssRebase {
        source: &css, base, output: String::new(), copied_until: 0, limit, exceeded: false,
    };
    let parsed = {
        let mut input = Parser::new(&css);
        input.set_nested_block_limit(MAX_CSS_REBASE_DEPTH);
        rebase_css_tokens(&mut input, &mut rebase, false).is_ok()
    };
    if rebase.exceeded {
        return Err(compiler_error(format!("rebased stylesheet exceeds its {limit}-byte limit")));
    }
    if !parsed {
        return Err(compiler_error("stylesheet nesting is too deep to preserve local resource origins"));
    }
    if rebase.copied_until == 0 {
        enforce_render_source_bytes(css.len(), limit, "styles", "stylesheet snapshot")?;
        return Ok(css);
    }
    let tail = &css[rebase.copied_until..];
    enforce_render_source_bytes(rebase.output.len() + tail.len(), limit, "styles", "stylesheet snapshot")?;
    rebase.output.push_str(tail);
    Ok(rebase.output)
}

fn rebase_css_tokens(
    input: &mut Parser<'_>,
    rebase: &mut CssRebase<'_>,
    string_urls: bool,
) -> Result<(), ParseError<()>> {
    let mut import_target = false;
    loop {
        let start = input.position().byte_index();
        let Ok(token) = input.next_including_whitespace_and_comments().cloned() else { return Ok(()) };
        if matches!(token, Token::WhiteSpace(_) | Token::Comment(_)) { continue; }
        let string_url = std::mem::take(&mut import_target) || string_urls;
        match token {
            Token::AtKeyword(name) if name.eq_ignore_ascii_case("import") => import_target = true,
            Token::UnquotedUrl(value) => rebase.replace(start, input.position().byte_index(), &value, true),
            Token::QuotedString(value) if string_url => rebase.replace(start, input.position().byte_index(), &value, false),
            Token::Function(name) => {
                let string_urls = ["url", "src", "image", "image-set", "-webkit-image-set"]
                    .iter().any(|kind| name.eq_ignore_ascii_case(kind));
                input.parse_nested_block(|block| rebase_css_tokens(block, rebase, string_urls))?;
            }
            Token::CurlyBracketBlock | Token::ParenthesisBlock | Token::SquareBracketBlock => {
                input.parse_nested_block(|block| rebase_css_tokens(block, rebase, false))?;
            }
            _ => {}
        }
        if rebase.exceeded { return Err(ParseError::custom(())); }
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
        self.copy_bounded(source, destination, MAX_STAGED_BYTES).map(|_| ())
    }

    fn copy_bounded(&mut self, source: &Path, destination: &Path, limit: u64) -> io::Result<u64> {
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
        let remaining = limit.min(MAX_STAGED_BYTES - self.bytes);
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
        Ok(copied)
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
    source_limit: usize,
) -> io::Result<(PathBuf, usize)> {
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
        return Ok((entry, content.len()));
    }
    let source = source_file.ok_or_else(|| io::Error::other("missing Sass source"))?;
    let relative = source_base.and_then(|base| source.strip_prefix(base).ok())
        .ok_or_else(|| io::Error::other("stylesheet has no source directory"))?;
    let entry = root.join(relative);
    let copied = budget.copy_bounded(source, &entry, source_limit as u64)?;
    Ok((entry, copied as usize))
}

/// Compile one stylesheet to CSS text (css verbatim; scss/sass via Dart Sass).
pub fn compile_style(style: &StyleSpec, base_dir: Option<&str>) -> Result<String, YamPdfError> {
    compile_style_with_policy(style, base_dir, false, &mut StylesheetSourceBudget::default())
}

fn compile_style_with_policy(
    style: &StyleSpec, base_dir: Option<&str>, offline: bool, budget: &mut StylesheetSourceBudget,
) -> Result<String, YamPdfError> {
    let op = "styles";
    if let Some(content) = &style.content { budget.consume(content.len())?; }
    if style.kind == "css" {
        if let Some(content) = &style.content { return Ok(content.clone()); }
        return read_css_file(style, base_dir, budget).map(|(_, css)| css);
    }
    if style.kind != "scss" && style.kind != "sass" {
        return Err(YamPdfError::new(UNSUPPORTED_CAPABILITY, op, format!("style type {} needs a registered plugin", style.kind)));
    }
    let root = package_home();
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
        let metadata = fs::metadata(file).ok().filter(|metadata| metadata.is_file())
            .ok_or_else(|| compiler_error("stylesheet is not a regular file"))?;
        enforce_render_source_bytes(
            usize::try_from(metadata.len()).unwrap_or(usize::MAX), budget.remaining(), op, "stylesheet source",
        )?;
        let requested = Path::new(style.file.as_deref().unwrap_or(""));
        if !requested.is_absolute() && base.as_ref().is_some_and(|base| !file.starts_with(base)) {
            return Err(compiler_error("stylesheet is outside the supplied base directory"));
        }
    }
    let Compiler { program, prefix: mut args, stage_root } = compiler(&root, offline)?;
    let staging = TempDir::create(&stage_root, "yampdf-sass-")
        .map_err(|error| compiler_error(format!("stage mkdir: {error}")))?;
    let workspace = fs::canonicalize(staging.path())
        .map_err(|error| compiler_error(format!("stage path: {error}")))?;
    let (input, source_bytes) = stage_stylesheet(&workspace, style, base.as_deref(), source.as_deref(), budget.remaining())
        .map_err(|error| compiler_error(format!("stage stylesheet: {error}")))?;
    if source.is_some() {
        budget.consume(source_bytes)?;
    }
    let load_base = workspace.join("source");
    args.push(sass_argument_path(&input)?);
    args.push("--no-source-map".into());
    args.push(format!("--load-path={}", sass_argument_path(&load_base)?));
    if style.kind == "sass" { args.push("--indented".into()); }
    let timeout = compiler_timeout_ms();
    let output = run_captured(
        &program, &args, Duration::from_millis(timeout),
        render_source_limits().stylesheet_bytes, MAX_COMPILER_DIAGNOSTICS,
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
    String::from_utf8(output.stdout).map_err(|_| compiler_error("compiler output is not valid UTF-8"))
}

/// Compile ordered sheets and concatenate (order preserved per contract).
pub fn compile_styles(styles: &[StyleSpec], base_dir: Option<&str>) -> Result<String, YamPdfError> {
    let mut out = String::new();
    let mut budget = StylesheetSourceBudget::default();
    let limits = render_source_limits();
    enforce_render_stylesheet_count(styles.len(), "styles")?;
    for style in styles {
        let css = compile_style_with_policy(style, base_dir, false, &mut budget)?;
        enforce_render_source_bytes(out.len() + css.len() + 1, limits.aggregate_stylesheet_bytes, "styles", "compiled stylesheets")?;
        out.push_str(&css);
        out.push('\n');
    }
    Ok(out)
}

#[cfg(test)]
mod offline_policy_tests {
    use super::*;
    use std::ffi::OsString;
    use std::sync::Mutex;

    static ENV: Mutex<()> = Mutex::new(());

    struct Restore(&'static str, Option<OsString>);
    impl Restore {
        fn set(key: &'static str, value: impl AsRef<std::ffi::OsStr>) -> Self {
            let previous = std::env::var_os(key);
            std::env::set_var(key, value);
            Self(key, previous)
        }
    }
    impl Drop for Restore {
        fn drop(&mut self) {
            if let Some(value) = self.1.as_ref() {
                std::env::set_var(self.0, value);
            } else {
                std::env::remove_var(self.0);
            }
        }
    }

    fn sass() -> StyleSpec {
        StyleSpec { kind: "scss".into(), content: Some("p { color: red; }".into()), file: None }
    }

    #[test]
    fn explicit_job_policy_and_core_environment_fallback_are_offline() {
        let _guard = ENV.lock().unwrap();
        let cache = crate::io::process_guard::TempDir::create(&std::env::temp_dir(), "sass-offline-policy-").unwrap();
        let _cache = Restore::set("YAMPDF_SASS_CACHE_DIR", cache.path());
        let _compiler = Restore::set("YAMPDF_SASS_COMPILER", "");
        let style = sass();
        let explicit = match prepare_render_stylesheet(&style, None, "offline", &mut StylesheetSourceBudget::default()) {
            Err(error) => error,
            Ok(_) => panic!("a cold offline Sass cache must fail"),
        };
        assert!(explicit.message.contains("offline policy"));

        let _offline = Restore::set("YAMPDF_OFFLINE", "1");
        let environment = match prepare_render_stylesheet(&style, None, "pinned", &mut StylesheetSourceBudget::default()) {
            Err(error) => error,
            Ok(_) => panic!("YAMPDF_OFFLINE must refuse a cold Sass cache"),
        };
        assert!(environment.message.contains("offline policy"));
    }
}

#[cfg(test)]
mod dart_argument_path_tests {
    use super::{normalize_dart_argument_path, sass_argument_path};
    use std::path::Path;

    #[test]
    fn normalizes_only_supported_verbatim_windows_paths_for_sass() {
        assert_eq!(
            sass_argument_path(Path::new(r"\\?\C:\Users\runner\sass\input.scss")).unwrap(),
            r"C:\Users\runner\sass\input.scss",
        );
        assert_eq!(
            normalize_dart_argument_path(r"\\?\UNC\server\share\sass\input.scss").unwrap(),
            r"\\server\share\sass\input.scss",
        );
        assert_eq!(
            normalize_dart_argument_path(r"C:\Users\runner\sass\input.scss").unwrap(),
            r"C:\Users\runner\sass\input.scss",
        );
        assert_eq!(
            normalize_dart_argument_path(r"\\server\share\sass\input.scss").unwrap(),
            r"\\server\share\sass\input.scss",
        );
        assert_eq!(
            normalize_dart_argument_path("/tmp/yampdf/sass/input.scss").unwrap(),
            "/tmp/yampdf/sass/input.scss",
        );
    }

    #[test]
    fn refuses_unsupported_or_incomplete_windows_namespaces() {
        for path in [
            r"\\?\Volume{00000000-0000-0000-0000-000000000000}\sass.scss",
            r"\\?\GLOBALROOT\Device\HarddiskVolume1\sass.scss",
            r"\\.\PhysicalDrive0",
            r"\\?\UNC\server",
            r"\\?\UNC\\share\sass.scss",
            r"\\?\C:\sass\name.",
            "\\\\?\\C:\\sass\\name ",
            r"\\?\C:\sass\NUL.txt",
            r"\\?\C:\sass\COM1.scss",
            r"\\?\UNC\server\share.\sass.scss",
            r"\\?\UNC\server\share\LPT2.scss",
        ] {
            assert!(normalize_dart_argument_path(path).is_err(), "accepted {path:?}");
        }
    }
}

#[cfg(test)]
mod source_budget_tests {
    use super::*;
    use crate::contract::errors_constant::INVALID_INPUT;

    #[test]
    fn render_source_budget_charges_each_sheet_before_the_next_source_is_read() {
        let limits = render_source_limits();
        let mut budget = StylesheetSourceBudget::default();
        for _ in 0..limits.aggregate_stylesheet_bytes / limits.stylesheet_bytes {
            budget.consume(limits.stylesheet_bytes).unwrap();
        }
        let remaining = limits.aggregate_stylesheet_bytes % limits.stylesheet_bytes;
        budget.consume(remaining).unwrap();
        assert_eq!(budget.consume(1).unwrap_err().code, INVALID_INPUT);
    }

    #[test]
    fn render_source_budget_passes_only_the_bounded_sass_snapshot_to_the_compiler() {
        let temp = std::env::temp_dir();
        let sources = TempDir::create(&temp, "yampdf-sass-limit-source-").unwrap();
        let staging = TempDir::create(&temp, "yampdf-sass-limit-stage-").unwrap();
        let source = sources.path().join("style.scss");
        let text = "$ink: red;";
        fs::write(&source, text).unwrap();
        let style = StyleSpec { kind: "scss".into(), content: None, file: Some("style.scss".into()) };
        let (snapshot, size) = stage_stylesheet(staging.path(), &style, None, Some(&source), text.len()).unwrap();
        assert_eq!(size, text.len());
        fs::write(&source, "$ink: blue;").unwrap();
        assert_eq!(fs::read_to_string(snapshot).unwrap(), text);

        let next_staging = TempDir::create(&temp, "yampdf-sass-limit-stage-").unwrap();
        assert!(stage_stylesheet(next_staging.path(), &style, None, Some(&source), text.len()).is_err());
    }

    #[test]
    fn stylesheet_snapshot_rebase_preserves_the_existing_nesting_limit() {
        let base = Url::parse("file:///document/assets/theme.css").unwrap();
        let nested = |depth: usize, url: &str| format!("{}{}{}", "{".repeat(depth), url, "}".repeat(depth));
        let maximum = usize::from(MAX_CSS_REBASE_DEPTH);
        let input = nested(maximum, "url(x.png)");
        let expected = nested(maximum, "url(\"file:///document/assets/x.png\")");
        assert_eq!(rebase_stylesheet(input, &base, 8192).unwrap(), expected);
        assert!(rebase_stylesheet(nested(maximum + 1, "url(x.png)"), &base, 8192).is_err());
    }

    #[test]
    fn stylesheet_snapshot_rebase_keeps_invalid_and_literal_tokens() {
        let base = Url::parse("file:///document/assets/theme.css").unwrap();
        let sources = [
            r#"/* url(comment.png) */ body { content: "url(literal.png)"; bad: url(invalid"quote); good: url(x.png) }"#,
            "body { content: \"broken\n; background: url(x.png) }",
        ];
        for original in sources {
            let expected = original.replace("url(x.png)", "url(\"file:///document/assets/x.png\")");
            assert_eq!(rebase_stylesheet(original.to_owned(), &base, 8192).unwrap(), expected);
        }
    }

    #[test]
    fn stylesheet_snapshot_rebase_rejects_expansion_past_the_output_budget() {
        let base = Url::parse("file:///document/assets/theme.css").unwrap();
        let source = "body { background: url(x.png) }";
        let expected = "body { background: url(\"file:///document/assets/x.png\") }";
        assert_eq!(rebase_stylesheet(source.to_owned(), &base, expected.len()).unwrap(), expected);
        assert!(rebase_stylesheet(source.to_owned(), &base, expected.len() - 3).is_err());
    }
}
