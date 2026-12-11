//! YamPdf stable error codes — mirror of core/contract/errors.constant.ts.
//! The code set is part of the neutral contract v0: adapters map these exact
//! strings to their language's error type. Never rename without a contract
//! version bump.

/// Stable diagnostic returned through the C ABI as JSON.
#[derive(Debug, Clone)]
pub struct YamPdfError {
    pub code: &'static str,
    pub operation: String,
    pub message: String,
}

impl YamPdfError {
    pub fn new(code: &'static str, operation: impl Into<String>, message: impl Into<String>) -> Self {
        Self { code, operation: operation.into(), message: message.into() }
    }

    /// Serializable diagnostic: {ok:false, code, operation, message}.
    pub fn to_json(&self) -> String {
        serde_json::json!({
            "ok": false,
            "code": self.code,
            "operation": self.operation,
            "message": self.message,
        })
        .to_string()
    }
}

impl std::fmt::Display for YamPdfError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "[{}] {}: {}", self.code, self.operation, self.message)
    }
}

impl std::error::Error for YamPdfError {}

pub const INVALID_INPUT: &str = "INVALID_INPUT";
pub const RESOURCE_MISSING: &str = "RESOURCE_MISSING";
pub const ENGINE_UNAVAILABLE: &str = "ENGINE_UNAVAILABLE";
pub const ENGINE_VERSION_MISMATCH: &str = "ENGINE_VERSION_MISMATCH";
pub const RENDER_TIMEOUT: &str = "RENDER_TIMEOUT";
pub const IO_ERROR: &str = "IO_ERROR";
pub const PDF_INVALID: &str = "PDF_INVALID";
pub const OVERFLOW: &str = "OVERFLOW";
pub const CANCELLED: &str = "CANCELLED";
pub const COMPILE_FAILED: &str = "COMPILE_FAILED";
pub const SECURITY_POLICY: &str = "SECURITY_POLICY";
pub const UNSUPPORTED_CAPABILITY: &str = "UNSUPPORTED_CAPABILITY";
pub const UNSUPPORTED_PLATFORM: &str = "UNSUPPORTED_PLATFORM";

/// Classify an engine/transport failure message into a stable code — same
/// rules as classifyEngineFailure.
pub fn classify_engine_failure(msg: &str, operation: &str) -> YamPdfError {
    let code = if msg.contains("RENDER_TIMEOUT") || msg.contains("timed out") {
        RENDER_TIMEOUT
    } else if msg.contains("Resource temporarily unavailable")
        || msg.contains("WouldBlock")
        || msg.contains("os error 11")
    {
        // The socket's own read timeout expired: it had nothing to read for
        // as long as it was allowed to wait. That is a TIMEOUT, not a
        // broken connection, and the caller must be able to tell the two
        // apart.
        RENDER_TIMEOUT
    } else if msg.contains("ENGINE_UNAVAILABLE") || msg.contains("No such file") || msg.contains("spawn") {
        ENGINE_UNAVAILABLE
    } else if msg.contains("version") && msg.contains("mismatch") {
        ENGINE_VERSION_MISMATCH
    } else {
        IO_ERROR
    };
    YamPdfError::new(code, operation, msg.chars().take(300).collect::<String>())
}