//! Linux-only startup loader for explicitly configured local signer aliases.
//!
//! All sensitive material is read before the worker accepts a job. Config,
//! PKCS#12, passphrase, and trust-anchor files must be owned by the worker's
//! effective user and have no group/world permissions. The job protocol only
//! carries aliases and PDF input.

use std::{
    fs::OpenOptions,
    io::Read,
    path::{Path, PathBuf},
};

use openssl::{
    cms::{CMSOptions, CmsContentInfo},
    hash::MessageDigest,
    pkcs12::Pkcs12,
    pkey::{PKey, Private},
    stack::Stack,
    x509::X509,
};
use serde::Deserialize;
use zeroize::Zeroizing;

use crate::{
    contract::job_contract::signature_signing_limits,
    pdf::pdf_signer::ExternalCmsSigner,
    transport::signer_registry_service::{SignerRegistry, SignerRegistryBuilder},
    YamPdfError,
};

const CONFIG_VERSION: u32 = 1;
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct StartupConfig {
    version: u32,
    signers: Vec<SignerConfig>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct SignerConfig {
    alias: String,
    pkcs12_path: String,
    passphrase_path: String,
    fingerprint_sha256: String,
    trust_anchor_pem_paths: Vec<String>,
    reserved_cms_bytes: usize,
}

struct Pkcs12CmsSigner {
    certificate: X509,
    private_key: PKey<Private>,
    chain: Option<Stack<X509>>,
}

impl ExternalCmsSigner for Pkcs12CmsSigner {
    fn sign_detached(&mut self, signed_bytes: &[u8]) -> Result<Vec<u8>, YamPdfError> {
        CmsContentInfo::sign(
            Some(&self.certificate),
            Some(&self.private_key),
            self.chain.as_ref().map(|chain| &**chain),
            Some(signed_bytes),
            CMSOptions::BINARY | CMSOptions::DETACHED,
        )
        .and_then(|cms| cms.to_der())
        .map_err(|_| YamPdfError::new("IO_ERROR", "externalSigner", "configured local signer failed"))
    }
}

/// Load signer aliases once from YAMPDF_SIGNER_CONFIG.
///
/// Absence is an ordinary unconfigured worker. Errors intentionally carry no
/// file paths, JSON, key material, passphrases, or OpenSSL diagnostics.
pub fn load_from_env() -> Result<SignerRegistry, &'static str> {
    let Some(value) = std::env::var_os("YAMPDF_SIGNER_CONFIG") else {
        return Ok(SignerRegistry::empty());
    };
    #[cfg(unix)]
    {
        use std::os::unix::ffi::OsStrExt;
        if value.as_os_str().as_bytes().len() > signature_signing_limits().path_bytes {
            return Err("invalid signer startup configuration");
        }
    }
    let path = PathBuf::from(value);
    load_config(&path)
}

fn load_config(path: &Path) -> Result<SignerRegistry, &'static str> {
    let limits = signature_signing_limits();
    let bytes = Zeroizing::new(read_owner_only(path, limits.config_bytes)?);
    let config: StartupConfig =
        serde_json::from_slice(&bytes).map_err(|_| "invalid signer startup configuration")?;
    if config.version != CONFIG_VERSION
        || config.signers.is_empty()
        || config.signers.len() > limits.max_signer_aliases
    {
        return Err("invalid signer startup configuration");
    }
    let config_dir = path.parent().unwrap_or_else(|| Path::new("."));
    let mut registry = SignerRegistryBuilder::new();
    for signer in config.signers {
        let p12_path = resolve_config_path(config_dir, &signer.pkcs12_path)?;
        let passphrase_path = resolve_config_path(config_dir, &signer.passphrase_path)?;
        let p12 = Zeroizing::new(read_owner_only(&p12_path, limits.pkcs12_bytes)?);
        let mut passphrase_bytes = Zeroizing::new(read_owner_only(&passphrase_path, limits.passphrase_bytes)?);
        if passphrase_bytes.ends_with(b"\n") {
            passphrase_bytes.pop();
            if passphrase_bytes.ends_with(b"\r") {
                passphrase_bytes.pop();
            }
        }
        if passphrase_bytes.is_empty() {
            return Err("invalid signer startup configuration");
        }
        let passphrase = Zeroizing::new(
            String::from_utf8(passphrase_bytes.to_vec())
                .map_err(|_| "invalid signer startup configuration")?,
        );
        let identity = Pkcs12::from_der(&p12).map_err(|_| "invalid signer startup configuration")?;
        let parsed = identity.parse2(&passphrase).map_err(|_| "invalid signer startup configuration")?;
        let certificate = parsed.cert.ok_or("invalid signer startup configuration")?;
        let private_key = parsed.pkey.ok_or("invalid signer startup configuration")?;
        if !certificate.public_key().map_err(|_| "invalid signer startup configuration")?
            .public_eq(&private_key)
        {
            return Err("invalid signer startup configuration");
        }
        let fingerprint = certificate
            .digest(MessageDigest::sha256())
            .map_err(|_| "invalid signer startup configuration")?;
        let expected = parse_sha256_fingerprint(&signer.fingerprint_sha256)?;
        if fingerprint.as_ref() != expected {
            return Err("invalid signer startup configuration");
        }

        let limits = signature_signing_limits();
        if signer.trust_anchor_pem_paths.is_empty()
            || signer.trust_anchor_pem_paths.len() > limits.trust_anchors
        {
            return Err("invalid signer startup configuration");
        }
        let mut anchors = Vec::with_capacity(signer.trust_anchor_pem_paths.len());
        for root_path in &signer.trust_anchor_pem_paths {
            let root_path = resolve_config_path(config_dir, root_path)?;
            anchors.push(read_owner_only(&root_path, limits.trust_anchor_pem_bytes)?);
        }
        let expected: [u8; 32] = expected;
        registry
            .register(
                &signer.alias,
                expected,
                anchors,
                signer.reserved_cms_bytes,
                Pkcs12CmsSigner { certificate, private_key, chain: parsed.ca },
            )
            .map_err(|_| "invalid signer startup configuration")?;
    }
    Ok(registry.build())
}

fn resolve_config_path(base: &Path, value: &str) -> Result<PathBuf, &'static str> {
    if value.is_empty() || value.as_bytes().len() > signature_signing_limits().path_bytes {
        return Err("invalid signer startup configuration");
    }
    let path = Path::new(value);
    Ok(if path.is_absolute() { path.to_path_buf() } else { base.join(path) })
}

fn read_owner_only(path: &Path, limit: usize) -> Result<Vec<u8>, &'static str> {
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (path, limit);
        return Err("local signer configuration is supported on Linux only");
    }
    #[cfg(target_os = "linux")]
    {
        use std::os::unix::fs::{MetadataExt, OpenOptionsExt};
        let mut options = OpenOptions::new();
        options.read(true).custom_flags(libc::O_CLOEXEC | libc::O_NOFOLLOW | libc::O_NONBLOCK);
        let file = options.open(path).map_err(|_| "invalid signer startup configuration")?;
        let metadata = file.metadata().map_err(|_| "invalid signer startup configuration")?;
        // SAFETY: geteuid reads the current process's effective uid.
        let effective_uid = unsafe { libc::geteuid() };
        if !metadata.is_file()
            || metadata.uid() != effective_uid
            || metadata.mode() & 0o077 != 0
            || metadata.len() > limit as u64
        {
            return Err("invalid signer startup configuration");
        }
        let mut bytes = Vec::with_capacity(metadata.len() as usize);
        file.take(limit as u64 + 1)
            .read_to_end(&mut bytes)
            .map_err(|_| "invalid signer startup configuration")?;
        if bytes.len() > limit {
            return Err("invalid signer startup configuration");
        }
        Ok(bytes)
    }
}

fn parse_sha256_fingerprint(value: &str) -> Result<[u8; 32], &'static str> {
    if value.len() != 64 || !value.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err("invalid signer startup configuration");
    }
    let mut result = [0; 32];
    for (index, output) in result.iter_mut().enumerate() {
        let byte = u8::from_str_radix(&value[index * 2..index * 2 + 2], 16)
            .map_err(|_| "invalid signer startup configuration")?;
        *output = byte;
    }
    Ok(result)
}
