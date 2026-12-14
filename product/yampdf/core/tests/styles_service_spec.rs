//! The styles service refuses what it cannot read, and its compiler is bounded.
//!
//! The negative proof of the OLD code: a stylesheet that is a directory, a
//! stylesheet without permissions or a stylesheet that vanished took the
//! caller down with a panic (`unwrap` on the file's name, `unwrap` on the
//! read), and a compiler that never answered held the caller forever.

use std::path::PathBuf;

use yampdf::contract::errors_constant::{COMPILE_FAILED, RESOURCE_MISSING};
use yampdf::contract::job_contract::StyleSpec;
use yampdf::styles::styles_service::compile_style;

static COMPILER_ENV: std::sync::Mutex<()> = std::sync::Mutex::new(());

fn sheet(file: &str) -> StyleSpec {
    StyleSpec { kind: "scss".into(), content: None, file: Some(file.into()) }
}

/// A directory outside the package, so the service stages a copy of it.
fn outside_dir(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("yampdf-styles-{name}"));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).expect("the scratch directory must be creatable");
    dir
}

#[test]
fn a_directory_in_place_of_a_file_is_refused_not_a_panic() {
    let _env = COMPILER_ENV.lock().unwrap();
    let dir = outside_dir("directory");
    std::fs::create_dir(dir.join("style.scss")).expect("the directory must be creatable");
    let err = compile_style(&sheet("style.scss"), Some(dir.to_str().unwrap()))
        .expect_err("a directory is not a stylesheet");
    assert_eq!(err.code, COMPILE_FAILED, "a directory in place of a file is a compile failure");
}

#[test]
#[cfg(unix)]
fn a_file_without_permissions_is_refused_not_a_panic() {
    let _env = COMPILER_ENV.lock().unwrap();
    let dir = outside_dir("noperm");
    let file = dir.join("style.scss");
    std::fs::write(&file, "$c: red;\n").expect("the stylesheet must be writable");
    let mut perms = std::fs::metadata(&file).expect("the stylesheet must exist").permissions();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        perms.set_mode(0o000);
    }
    std::fs::set_permissions(&file, perms).expect("the permissions must be settable");
    let err = compile_style(&sheet("style.scss"), Some(dir.to_str().unwrap()))
        .expect_err("a stylesheet without permissions cannot be read");
    // The permissions are restored so the scratch directory can be removed.
    let mut perms = std::fs::metadata(&file).expect("the stylesheet must exist").permissions();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        perms.set_mode(0o644);
    }
    std::fs::set_permissions(&file, perms).ok();
    assert_eq!(err.code, COMPILE_FAILED, "a stylesheet without permissions is a compile failure");
}

#[test]
fn a_stylesheet_that_vanished_is_refused_not_a_panic() {
    let _env = COMPILER_ENV.lock().unwrap();
    let dir = outside_dir("vanished");
    let file = dir.join("style.scss");
    std::fs::write(&file, "$c: red;\n").expect("the stylesheet must be writable");
    std::fs::remove_file(&file).expect("the stylesheet must be removable");
    let err = compile_style(&sheet("style.scss"), Some(dir.to_str().unwrap()))
        .expect_err("a stylesheet that vanished cannot be read");
    assert_eq!(err.code, COMPILE_FAILED, "a stylesheet that vanished is a compile failure");
}

#[test]
#[cfg(unix)]
fn a_compiler_that_never_answers_is_refused() {
    let _env = COMPILER_ENV.lock().unwrap();
    let dir = outside_dir("never");
    std::fs::write(dir.join("style.scss"), "$c: red;\n").expect("the stylesheet must be writable");
    // A compiler that never answers: it starts and it never finishes.
    let fake = dir.join("never-answers.sh");
    std::fs::write(&fake, "#!/bin/sh\nsleep 600\n").expect("the fake compiler must be writable");
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mut perms = std::fs::metadata(&fake).expect("the fake compiler must exist").permissions();
        perms.set_mode(0o755);
        std::fs::set_permissions(&fake, perms).expect("the permissions must be settable");
    }
    std::env::set_var("YAMPDF_SASS_COMPILER", &fake);
    std::env::set_var("YAMPDF_SASS_TIMEOUT_MS", "600");
    let started = std::time::Instant::now();
    let err = compile_style(&sheet("style.scss"), Some(dir.to_str().unwrap()))
        .expect_err("a compiler that never answers must be refused");
    let elapsed = started.elapsed();
    std::env::remove_var("YAMPDF_SASS_COMPILER");
    std::env::remove_var("YAMPDF_SASS_TIMEOUT_MS");
    assert_eq!(err.code, COMPILE_FAILED, "a compiler that never answers is a compile failure");
    assert!(
        err.message.contains("timeout"),
        "the refusal must say it was a timeout: {}",
        err.message
    );
    assert!(
        elapsed < std::time::Duration::from_secs(20),
        "the caller must not wait for the compiler: it waited {elapsed:?}"
    );
}

#[test]
fn a_missing_stylesheet_is_still_refused() {
    let _env = COMPILER_ENV.lock().unwrap();
    let dir = outside_dir("missing");
    let err = compile_style(&sheet("absent.scss"), Some(dir.to_str().unwrap()))
        .expect_err("a stylesheet that was never there cannot be read");
    assert!(
        err.code == COMPILE_FAILED || err.code == RESOURCE_MISSING,
        "a missing stylesheet is refused with a stable code: {}",
        err.code
    );
}

#[test]
fn plain_css_returns_verbatim_without_needing_a_sass_compiler() {
    let style = StyleSpec { kind: "css".into(), content: Some("p { color: red; }".into()), file: None };
    assert_eq!(compile_style(&style, None).unwrap(), "p { color: red; }");
}

#[cfg(target_os = "linux")]
#[test]
fn sass_resolves_inline_and_nested_modules_from_the_caller_base() {
    use std::fs;
    use yampdf::io::process_guard::TempDir;
    let _env = COMPILER_ENV.lock().unwrap();
    let source = TempDir::create(&std::env::temp_dir(), "yampdf-sass-imports").unwrap();
    let base = source.path();
    fs::create_dir(base.join("pages")).unwrap();
    fs::create_dir(base.join("theme")).unwrap();
    fs::create_dir(base.join("tokens")).unwrap();
    fs::write(base.join("tokens/_palette.scss"), "$ink: red;").unwrap();
    fs::write(base.join("theme/colors.scss"), "@forward '../tokens/palette';").unwrap();
    std::os::unix::fs::symlink("colors.scss", base.join("theme/local-colors.scss")).unwrap();
    fs::write(base.join("pages/main.scss"), "@use '../theme/colors'; p { color: colors.$ink; }").unwrap();
    let inline = StyleSpec {
        kind: "scss".into(),
        content: Some("@use './theme/local-colors' as colors; p { color: colors.$ink; }".into()),
        file: None,
    };
    let expected = "p {\n  color: red;\n}";
    for input in [inline, sheet("pages/main.scss")] {
        assert_eq!(compile_style(&input, base.to_str()).unwrap().trim(), expected);
    }
}

#[cfg(target_os = "linux")]
#[test]
fn sass_does_not_charge_unrelated_project_files_to_its_staging_budget() {
    use std::fs;
    use yampdf::io::process_guard::TempDir;
    let _env = COMPILER_ENV.lock().unwrap();
    let source = TempDir::create(&std::env::temp_dir(), "yampdf-sass-unrelated-files").unwrap();
    let dependencies = source.path().join("dependencies");
    fs::create_dir(&dependencies).unwrap();
    for index in 0..=16_384 {
        fs::write(dependencies.join(format!("{index}.js")), b"").unwrap();
    }

    let inline = StyleSpec {
        kind: "scss".into(),
        content: Some("$ink: red; p { color: $ink; }".into()),
        file: None,
    };
    assert_eq!(
        compile_style(&inline, source.path().to_str()).unwrap().trim(),
        "p {\n  color: red;\n}"
    );
}

#[cfg(unix)]
#[test]
fn a_successful_sass_compiler_with_an_inherited_pipe_returns_promptly() {
    use std::fs;
    use std::os::unix::fs::PermissionsExt;
    use std::time::{Duration, Instant};
    use yampdf::io::process_guard::TempDir;
    let _env = COMPILER_ENV.lock().unwrap();
    let source = TempDir::create(&std::env::temp_dir(), "yampdf-sass-success").unwrap();
    let fake = source.path().join("sass");
    fs::write(&fake, "#!/bin/sh\nsleep 8 &\nprintf 'p { color: red; }'\n").unwrap();
    fs::set_permissions(&fake, fs::Permissions::from_mode(0o700)).unwrap();
    let previous = std::env::var_os("YAMPDF_SASS_COMPILER");
    std::env::set_var("YAMPDF_SASS_COMPILER", fake);
    let started = Instant::now();
    let result = compile_style(&StyleSpec {
        kind: "scss".into(),
        content: Some("$ink: red;".into()),
        file: None,
    }, None);
    if let Some(value) = previous {
        std::env::set_var("YAMPDF_SASS_COMPILER", value);
    } else {
        std::env::remove_var("YAMPDF_SASS_COMPILER");
    }
    assert!(started.elapsed() < Duration::from_secs(3));
    assert_eq!(result.unwrap(), "p { color: red; }");
}
