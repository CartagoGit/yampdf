//! The one Sass manifest must pin the exact official archive and runtime for
//! every admitted native target without extracting or running any asset.
use std::collections::BTreeSet;
use yampdf::styles::sass_toolchain::{host_target_key, manifest, target, target_key_for};

struct ExpectedTarget {
    id: &'static str,
    archive: &'static str,
    format: &'static str,
    archive_bytes: u64,
    archive_sha256: &'static str,
    runtime: &'static str,
    runtime_bytes: u64,
    runtime_sha256: &'static str,
    snapshot_bytes: u64,
    snapshot_sha256: &'static str,
    license_bytes: u64,
    license_sha256: &'static str,
}

const EXPECTED: &[ExpectedTarget] = &[
    ExpectedTarget {
        id: "linux-arm64-musl", archive: "dart-sass-1.108.2-linux-arm64-musl.tar.gz", format: "tar.gz",
        archive_bytes: 4_407_067, archive_sha256: "4931bc8b31dcbf0dbf28ad5e390c275625b430ac8d8c006bbcd6fe58c8a3248b",
        runtime: "dart-sass/src/dart", runtime_bytes: 5_572_880, runtime_sha256: "b11c1fe33895b73eda3cf3a8780035448398041ad4b7c94f4821b14c857e7282",
        snapshot_bytes: 5_223_840, snapshot_sha256: "cd1c7ba5a3f153945bccd9d4e70e5694b1e31406496ff482d08b715b2d97ee09",
        license_bytes: 84_497, license_sha256: "300102c64ae32cb1ac7e8da418ed42c50f4ec8ba6a38a68f7f53e5bb5a7845bd",
    },
    ExpectedTarget {
        id: "linux-arm64-glibc", archive: "dart-sass-1.108.2-linux-arm64.tar.gz", format: "tar.gz",
        archive_bytes: 4_349_671, archive_sha256: "1c7a587c81467e8f7551d71e5d62845b53270033c5cc3d36aa8fa07330a5d2a9",
        runtime: "dart-sass/src/dart", runtime_bytes: 5_467_504, runtime_sha256: "b589bcfa4005be37ed1e34bf8189f7fcf2ef486583e275ea777cfa823b0ea133",
        snapshot_bytes: 5_222_936, snapshot_sha256: "1dce91e1b4aa309fc09d8f96cbdb4b81a43c18dde7aeae455f4b3965b1a386c9",
        license_bytes: 84_497, license_sha256: "300102c64ae32cb1ac7e8da418ed42c50f4ec8ba6a38a68f7f53e5bb5a7845bd",
    },
    ExpectedTarget {
        id: "linux-x64-musl", archive: "dart-sass-1.108.2-linux-x64-musl.tar.gz", format: "tar.gz",
        archive_bytes: 4_487_605, archive_sha256: "a5519557dac62fbe468428d0025043e0cf4344bda2f7f6e3c3cb2fccc1f37b62",
        runtime: "dart-sass/src/dart", runtime_bytes: 5_819_544, runtime_sha256: "b361f7c3454fc53fdc04433c30c2f7bad282c0d9c5cd431ac292439acb904c97",
        snapshot_bytes: 5_240_056, snapshot_sha256: "fc9dcb63c7842b7fd99e40a9f19b88506ceeda265c39190af73936d2e3894b53",
        license_bytes: 84_497, license_sha256: "300102c64ae32cb1ac7e8da418ed42c50f4ec8ba6a38a68f7f53e5bb5a7845bd",
    },
    ExpectedTarget {
        id: "linux-x64-glibc", archive: "dart-sass-1.108.2-linux-x64.tar.gz", format: "tar.gz",
        archive_bytes: 4_438_585, archive_sha256: "32d2eb5b83cbc180fce9657ff3c57401a9006c59eccfe0bfdde0aa755a66d42f",
        runtime: "dart-sass/src/dart", runtime_bytes: 5_710_176, runtime_sha256: "3599c987228070f342c80d29353f496c8efc72c620c75fc4d59e5671666b2f72",
        snapshot_bytes: 5_223_728, snapshot_sha256: "78fefcf6ae309c877234a058b0ad34d1b48bad99679269b2dca4cd82779c06cf",
        license_bytes: 84_497, license_sha256: "300102c64ae32cb1ac7e8da418ed42c50f4ec8ba6a38a68f7f53e5bb5a7845bd",
    },
    ExpectedTarget {
        id: "macos-arm64", archive: "dart-sass-1.108.2-macos-arm64.tar.gz", format: "tar.gz",
        archive_bytes: 4_277_823, archive_sha256: "95b1bbb13f0b38ba8aacefae45ef23f11271231d24fb57b1593c9e2adf65481c",
        runtime: "dart-sass/src/dart", runtime_bytes: 4_842_384, runtime_sha256: "d1b223070b45010702741175716dfcded8e92ca54ed81033eda57333dd336863",
        snapshot_bytes: 5_639_888, snapshot_sha256: "5062711e2c9168f7f48502b37fee777372ce79d525476b2dd83ba7f736b96ec5",
        license_bytes: 84_497, license_sha256: "300102c64ae32cb1ac7e8da418ed42c50f4ec8ba6a38a68f7f53e5bb5a7845bd",
    },
    ExpectedTarget {
        id: "macos-x64", archive: "dart-sass-1.108.2-macos-x64.tar.gz", format: "tar.gz",
        archive_bytes: 4_471_868, archive_sha256: "8822d1f3715d84126a6adfe7053559a64e69687bb6e1b5da0d7f854b0c6ba2fa",
        runtime: "dart-sass/src/dart", runtime_bytes: 5_133_488, runtime_sha256: "61fad688e81256295ba547104f96f72a11222d182bfd53ad191cd30268641f28",
        snapshot_bytes: 5_727_296, snapshot_sha256: "4b6bc65f4e592ab97a55bc9ff5ca48c6cfc9701214d6f390b808e21102aff0ca",
        license_bytes: 84_497, license_sha256: "300102c64ae32cb1ac7e8da418ed42c50f4ec8ba6a38a68f7f53e5bb5a7845bd",
    },
    ExpectedTarget {
        id: "windows-arm64", archive: "dart-sass-1.108.2-windows-arm64.zip", format: "zip",
        archive_bytes: 4_676_246, archive_sha256: "dbf45de59a696d6a741f8edf25ec5e55fb49c1db8b24e64a42dd72976337fa9c",
        runtime: "dart-sass/src/dart.exe", runtime_bytes: 5_150_208, runtime_sha256: "1c03cebefa9b23b122a8457f5e1b412505ae09b2683d7ed4e7187566bb25ff77",
        snapshot_bytes: 5_157_144, snapshot_sha256: "1c8335633654fcf232ee99aac92b2c9e3f2573144691b30ab9f3d4c37f234620",
        license_bytes: 84_517, license_sha256: "5b964c71eb3a84c07814eea48c79692040a5b2be52a34d15817da72c04bd62a9",
    },
    ExpectedTarget {
        id: "windows-x64", archive: "dart-sass-1.108.2-windows-x64.zip", format: "zip",
        archive_bytes: 4_807_005, archive_sha256: "8c9f35ac5a82090b36df59d3f411fe4403ce04332dff5abbfc633c91b5e3fe13",
        runtime: "dart-sass/src/dart.exe", runtime_bytes: 5_348_864, runtime_sha256: "571488e253924b2d6ec010d3a87d59372c3a9b09c06792a6f7ca80a1e4aa0c77",
        snapshot_bytes: 5_271_040, snapshot_sha256: "74d2ef57ddcb3c520a32a6f87f3d134163f1ee2ff82606f6c63b20a390b343f3",
        license_bytes: 84_517, license_sha256: "5b964c71eb3a84c07814eea48c79692040a5b2be52a34d15817da72c04bd62a9",
    },
];

fn is_sha256(value: &str) -> bool {
    value.len() == 64 && value.bytes().all(|byte| byte.is_ascii_hexdigit() && !byte.is_ascii_uppercase())
}

#[test]
fn manifest_matches_all_eight_verified_official_release_targets() {
    let manifest = manifest();
    assert_eq!(manifest.version, "1.108.2");
    assert_eq!(manifest.source, "https://github.com/sass/dart-sass/releases/tag/1.108.2");
    assert_eq!(manifest.license, "MIT");
    assert_eq!(manifest.targets.len(), EXPECTED.len());
    assert_eq!(manifest.targets.keys().map(String::as_str).collect::<BTreeSet<_>>(),
        EXPECTED.iter().map(|expected| expected.id).collect());

    for expected in EXPECTED {
        let target = target(expected.id).expect("every reviewed target is pinned");
        assert_eq!(target.url, format!("https://github.com/sass/dart-sass/releases/download/1.108.2/{}", expected.archive));
        assert_eq!(target.archive_format, expected.format);
        assert_eq!(target.archive_bytes, expected.archive_bytes);
        assert_eq!(target.archive_sha256, expected.archive_sha256);
        assert!(target.archive_bytes > 0);
        assert!(is_sha256(&target.archive_sha256));
        assert_eq!(target.runtime_path, expected.runtime);
        assert_eq!(target.runtime_bytes, expected.runtime_bytes);
        assert_eq!(target.runtime_sha256, expected.runtime_sha256);
        assert!(is_sha256(&target.runtime_sha256));
        assert_eq!(target.snapshot_path, "dart-sass/src/sass.snapshot");
        assert_eq!(target.snapshot_bytes, expected.snapshot_bytes);
        assert_eq!(target.snapshot_sha256, expected.snapshot_sha256);
        assert!(is_sha256(&target.snapshot_sha256));
        assert_eq!(target.license_path, "dart-sass/src/LICENSE");
        assert_eq!(target.license_bytes, expected.license_bytes);
        assert_eq!(target.license_sha256, expected.license_sha256);
        assert!(is_sha256(&target.license_sha256));
    }
}

#[test]
fn target_selection_distinguishes_linux_libc_and_rejects_unverified_targets() {
    for (os, arch, abi, expected) in [
        ("linux", "x86_64", "gnu", "linux-x64-glibc"),
        ("linux", "x86_64", "musl", "linux-x64-musl"),
        ("linux", "aarch64", "gnu", "linux-arm64-glibc"),
        ("linux", "aarch64", "musl", "linux-arm64-musl"),
        ("macos", "x86_64", "", "macos-x64"),
        ("macos", "aarch64", "", "macos-arm64"),
        ("windows", "x86_64", "msvc", "windows-x64"),
        ("windows", "aarch64", "msvc", "windows-arm64"),
    ] {
        assert_eq!(target_key_for(os, arch, abi), Some(expected));
    }
    assert_eq!(target_key_for("linux", "x86_64", ""), None);
    assert_eq!(target_key_for("windows", "arm", "msvc"), None);
    assert_eq!(target_key_for("freebsd", "x86_64", ""), None);
    if let Some(host) = host_target_key() {
        assert!(target(host).is_some());
    }
}

#[test]
fn current_slim_linux_x64_pins_are_a_projection_of_the_new_manifest() {
    let linux_x64 = target("linux-x64-glibc").unwrap();
    assert_eq!(linux_x64.archive_sha256, "32d2eb5b83cbc180fce9657ff3c57401a9006c59eccfe0bfdde0aa755a66d42f");
    assert_eq!(linux_x64.runtime_sha256, "3599c987228070f342c80d29353f496c8efc72c620c75fc4d59e5671666b2f72");
    assert_eq!(linux_x64.snapshot_sha256, "78fefcf6ae309c877234a058b0ad34d1b48bad99679269b2dca4cd82779c06cf");
}
