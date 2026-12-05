//! Atomic save — the "no overwrite" guarantee is ATOMIC, not a check.
//!
//! The decision to create the target is made by the filesystem in one step,
//! so a writer that appears between a check and a write can never be
//! replaced. Eight writers racing for the same path must produce exactly
//! one winner.
//!
//! cargo test --release --test save_spec -- --test-threads=1
use yampdf::errors_constant::IO_ERROR;
use yampdf::save_service::{save, SaveOptions};

fn temp_dir(tag: &str) -> std::path::PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "yampdf-save-{tag}-{:x}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

#[test]
fn refuses_overwrite_by_default() {
    let dir = temp_dir("test");
    let p = dir.join("a.pdf");
    std::fs::write(&p, b"old").unwrap();
    let e = save(b"new", p.to_str().unwrap(), &SaveOptions { overwrite: false }).unwrap_err();
    assert_eq!(e.code, IO_ERROR);
    assert_eq!(std::fs::read(&p).unwrap(), b"old");
    save(b"new", p.to_str().unwrap(), &SaveOptions { overwrite: true }).unwrap();
    assert_eq!(std::fs::read(&p).unwrap(), b"new");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn missing_dir_is_resource_missing() {
    let e = save(
        b"x",
        "/nonexistent-yampdf-dir/out.pdf",
        &SaveOptions { overwrite: false },
    )
    .unwrap_err();
    assert_eq!(e.code, "RESOURCE_MISSING");
}

#[test]
fn concurrent_saves_have_exactly_one_winner() {
    // The "no overwrite" guarantee must be ATOMIC. A check-then-write
    // implementation lets every writer that passes the check through, and
    // the last rename wins. With an atomic create, exactly ONE writer may
    // create the file and every other must be refused.
    let dir = temp_dir("race");
    let p = dir.join("race.pdf");
    let writers = 8;
    let barrier = std::sync::Arc::new(std::sync::Barrier::new(writers));
    let mut handles = Vec::new();
    for i in 0..writers {
        let p = p.clone();
        let barrier = barrier.clone();
        handles.push(std::thread::spawn(move || {
            barrier.wait();
            let payload = format!("writer-{i}");
            save(
                payload.as_bytes(),
                p.to_str().unwrap(),
                &SaveOptions { overwrite: false },
            )
        }));
    }
    let mut created = 0;
    let mut refused = 0;
    for h in handles {
        match h.join().unwrap() {
            Ok(_) => created += 1,
            Err(e) => {
                assert_eq!(e.code, IO_ERROR, "a losing writer must be refused with IO_ERROR");
                refused += 1;
            }
        }
    }
    assert_eq!(created, 1, "exactly one writer may create the file");
    assert_eq!(refused, writers - 1);
    // The winner's payload is the one that survived — never a mix.
    let content = std::fs::read(&p).unwrap();
    assert!(content.starts_with(b"writer-"), "unexpected content: {content:?}");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn overwrite_true_replaces_the_file() {
    let dir = temp_dir("overwrite");
    let p = dir.join("b.pdf");
    std::fs::write(&p, b"old").unwrap();
    save(b"new", p.to_str().unwrap(), &SaveOptions { overwrite: true }).unwrap();
    assert_eq!(std::fs::read(&p).unwrap(), b"new");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn the_saved_file_is_whole_and_leaves_no_staging_behind() {
    let dir = temp_dir("whole");
    let p = dir.join("whole.pdf");
    // A payload bigger than one filesystem block: a partial write would
    // leave a file of a different size, and a staging file left behind
    // would litter the caller's directory.
    let payload = vec![b'p'; 512 * 1024];
    save(&payload, p.to_str().unwrap(), &SaveOptions { overwrite: false }).unwrap();
    assert_eq!(
        std::fs::metadata(&p).unwrap().len(),
        payload.len() as u64,
        "the published file must hold the whole document"
    );
    let leftovers: Vec<String> = std::fs::read_dir(&dir)
        .unwrap()
        .filter_map(|e| e.ok())
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .filter(|n| n.starts_with(".yampdf-save-"))
        .collect();
    assert!(leftovers.is_empty(), "the staging must be gone: {leftovers:?}");
    let _ = std::fs::remove_dir_all(&dir);
}
