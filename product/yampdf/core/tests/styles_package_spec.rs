#![cfg(all(target_os = "linux", target_arch = "x86_64"))]

use std::ffi::{OsStr, OsString};
use std::fs;
use std::io::Write;
use std::os::unix::fs::PermissionsExt;
use std::path::Path;
use std::process::Command;

use yampdf::contract::errors_constant::COMPILE_FAILED;
use yampdf::contract::job_contract::StyleSpec;
use yampdf::io::process_guard::TempDir;
use yampdf::styles::styles_service::compile_style;

struct EnvGuard(&'static str, Option<OsString>);

impl EnvGuard {
    fn set(key: &'static str, value: impl AsRef<OsStr>) -> Self {
        let previous = std::env::var_os(key);
        std::env::set_var(key, value);
        Self(key, previous)
    }
}

impl Drop for EnvGuard {
    fn drop(&mut self) {
        match self.1.as_ref() {
            Some(value) => std::env::set_var(self.0, value),
            None => std::env::remove_var(self.0),
        }
    }
}

fn id(flag: &str) -> String {
    let output = Command::new("/usr/bin/id").arg(flag).output().unwrap();
    assert!(output.status.success());
    String::from_utf8(output.stdout).unwrap().trim().into()
}

fn provision_test_bundle(destination: &Path) {
    fs::create_dir_all(destination).unwrap();
    let user = format!("{}:{}", id("-u"), id("-g"));
    let mount = format!("{}:/bundle", destination.display());
    let result = Command::new("/usr/bin/docker").args([
        "run", "--rm", "--network", "none", "--user", &user, "-v", &mount,
        "yampdf-toolbox", "cp", "/opt/dart-sass/src/dart",
        "/opt/dart-sass/src/sass.snapshot", "/opt/dart-sass/src/LICENSE", "/bundle/",
    ]).output().unwrap();
    assert!(result.status.success(), "{}", String::from_utf8_lossy(&result.stderr));
}

fn inline(kind: &str, content: &str) -> StyleSpec {
    StyleSpec { kind: kind.into(), content: Some(content.into()), file: None }
}

#[test]
fn installed_sass_is_exact_isolated_and_fails_closed() {
    let temp = TempDir::create(&std::env::temp_dir(), "yampdf-sass-package-spec").unwrap();
    let home = temp.path().join("package");
    let scratch = temp.path().join("scratch");
    fs::create_dir_all(home.join("core")).unwrap();
    fs::create_dir(&scratch).unwrap();
    let bundle = home.join("runtime/dart-sass/src");
    provision_test_bundle(&bundle);

    let scss = inline("scss", "$ink: red; p { color: $ink; }");
    let sass = inline("sass", "$ink: red\np\n  color: $ink\n");
    let _explicit_default = EnvGuard::set("YAMPDF_SASS_COMPILER", "");
    // The missing-bundle case must exercise an empty cache even when a
    // developer already has a verified compiler in their user cache.
    let _cache_home = EnvGuard::set("XDG_CACHE_HOME", temp.path().join("cache"));
    let checkout = Path::new(env!("CARGO_MANIFEST_DIR"))
        .ancestors()
        .find(|path| path.join(".git").exists())
        .expect("the source crate has a repository ancestor");
    let development_css = {
        let _home = EnvGuard::set("YAMPDF_HOME", checkout);
        compile_style(&scss, None).expect("development uses the existing toolbox")
    };

    let _home = EnvGuard::set("YAMPDF_HOME", &home);
    let _offline = EnvGuard::set("YAMPDF_OFFLINE", "1");
    let _path = EnvGuard::set("PATH", temp.path().join("empty-path"));
    let _tmp = EnvGuard::set("TMPDIR", &scratch);
    assert_eq!(compile_style(&scss, None).unwrap(), development_css);
    assert_eq!(compile_style(&sass, None).unwrap(), development_css);

    let compiler = temp.path().join("explicit-sass");
    let called = temp.path().join("explicit-sass.called");
    fs::write(&compiler, format!(
        "#!/bin/sh\n: > '{}'; exec '{}' '{}' \"$@\"\n",
        called.display(), bundle.join("dart").display(), bundle.join("sass.snapshot").display(),
    )).unwrap();
    fs::set_permissions(&compiler, fs::Permissions::from_mode(0o700)).unwrap();
    {
        let _explicit = EnvGuard::set("YAMPDF_SASS_COMPILER", &compiler);
        assert_eq!(compile_style(&scss, None).unwrap(), development_css);
        assert!(called.is_file());
    }

    let snapshot = bundle.join("sass.snapshot");
    let mut tampered = fs::OpenOptions::new().append(true).open(&snapshot).unwrap();
    tampered.write_all(b"tamper").unwrap();
    drop(tampered);
    let error = compile_style(&scss, None).expect_err("tampered native bundle must be refused");
    assert_eq!(error.code, COMPILE_FAILED);
    assert_eq!(error.message, "packaged Sass snapshot is missing or invalid");
    fs::remove_dir_all(&bundle).unwrap();
    let error = compile_style(&sass, None).expect_err("missing native bundle must be refused");
    assert_eq!(error.code, COMPILE_FAILED);
    assert!(error.message.contains("offline policy"));
    assert_eq!(fs::read_dir(&scratch).unwrap().count(), 0);
}
