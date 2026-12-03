//! Styles compiler (roadmap S11) — REAL preprocessors, never hand-parsed CSS.
//! css passes verbatim; scss/sass compile through Dart Sass in the ONE toolbox
//! image via the same wrapper the TS oracle uses (bun sass-docker.script.ts).
//! Mirrors the retired TS styles compiler (r-6d636c78): ordered sheets, explicit baseDir,
//! staging inside the repo cache (container sees /work), stable codes.

use std::path::{Path, PathBuf};
use std::process::Command;

use crate::engine_service::package_home;
use crate::errors_constant::{YamPdfError, COMPILE_FAILED, RESOURCE_MISSING, UNSUPPORTED_CAPABILITY};
use crate::job_contract::StyleSpec;

fn stamp() -> String {
    format!("{:x}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos())
}

fn stage_dir(prefix: &str) -> Result<PathBuf, YamPdfError> {
    let base = package_home().join(".cache/yampdf/styles");
    std::fs::create_dir_all(&base).map_err(|e| YamPdfError::new(COMPILE_FAILED, "styles", format!("cache mkdir: {e}")))?;
    let p = base.join(format!("{prefix}{}", stamp()));
    std::fs::create_dir(&p).map_err(|e| YamPdfError::new(COMPILE_FAILED, "styles", format!("stage mkdir: {e}")))?;
    Ok(p)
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
    let wrapper = root.join("tools/scripts/toolbox/sass-docker.script.ts");
    let mut args: Vec<String> = Vec::new();
    let mut staging: Option<PathBuf> = None;
    let result = (|| -> Result<String, YamPdfError> {
        let input: PathBuf = if let Some(content) = &style.content {
            let st = stage_dir("inline-")?;
            let ext = if style.kind == "sass" { ".sass" } else { ".scss" };
            let p = st.join(format!("inline{ext}"));
            std::fs::write(&p, content).map_err(|e| YamPdfError::new(COMPILE_FAILED, op, format!("stage write: {e}")))?;
            staging = Some(st);
            p
        } else {
            let p = resolve_style(style.file.as_deref().unwrap_or(""), base_dir);
            if !p.exists() {
                return Err(YamPdfError::new(RESOURCE_MISSING, op, format!("stylesheet not found: {}", style.file.as_deref().unwrap_or(""))));
            }
            if !p.starts_with(&root) {
                // external file: stage a copy + sibling partials under the cache
                let st = stage_dir("file-")?;
                let staged = st.join(p.file_name().unwrap());
                std::fs::write(&staged, std::fs::read(&p).unwrap())
                    .map_err(|e| YamPdfError::new(COMPILE_FAILED, op, format!("stage copy: {e}")))?;
                if let Some(src_dir) = p.parent() {
                    if let Ok(entries) = std::fs::read_dir(src_dir) {
                        for e in entries.flatten() {
                            let name = e.file_name().to_string_lossy().to_string();
                            if name.starts_with('_') && (name.ends_with(".scss") || name.ends_with(".sass") || name.ends_with(".css")) {
                                let _ = std::fs::copy(e.path(), st.join(&name));
                            }
                        }
                    }
                }
                staging = Some(st);
                staged
            } else { p }
        };
        args.push(input.to_string_lossy().to_string());
        let load_base = staging.clone().unwrap_or_else(|| {
            base_dir.map(PathBuf::from).unwrap_or_else(|| input.parent().map(Path::to_path_buf).unwrap_or_default())
        });
        args.push("--no-source-map".into());
        args.push(format!("--load-path={}", load_base.display()));
        if style.kind == "sass" { args.push("--indented".into()); }
        let out = Command::new("bun")
            .arg(&wrapper)
            .args(&args)
            .output()
            .map_err(|e| YamPdfError::new(COMPILE_FAILED, op, format!("sass spawn: {e}")))?;
        if !out.status.success() {
            let detail = String::from_utf8_lossy(if out.stderr.is_empty() { &out.stdout } else { &out.stderr });
            let detail: String = detail.lines().take(4).collect::<Vec<_>>().join(" ").chars().take(300).collect();
            return Err(YamPdfError::new(COMPILE_FAILED, op, detail));
        }
        Ok(String::from_utf8_lossy(&out.stdout).to_string())
    })();
    if let Some(st) = staging { let _ = std::fs::remove_dir_all(st); }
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