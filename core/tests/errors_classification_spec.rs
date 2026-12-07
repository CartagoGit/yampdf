//! A failure is classified into the code a caller may rely on.
//!
//! The engine's connection carries a read timeout. When that timeout
//! expires the socket says it had nothing to read — the operating system
//! calls that EAGAIN — and a caller that reads it as a broken connection
//! is told the transport broke when the truth is that the render took too
//! long. The timeout has its own code, and the classification must give
//! it that code.
//!
//! cargo test --release --test errors_classification_spec -- --test-threads=1
use yampdf::contract::errors_constant::classify_engine_failure;

#[test]
fn the_socket_timeout_is_a_timeout() {
    // The exact message the PHP suite caught: a render that ran out of
    // time was reported as an IO error.
    let err = classify_engine_failure(
        "cdp read: IO error: Resource temporarily unavailable (os error 11)",
        "render",
    );
    assert_eq!(
        err.code, "RENDER_TIMEOUT",
        "a socket that had nothing to read until its timeout is a timeout, not a broken pipe: {}",
        err.message
    );
}

#[test]
fn every_shape_of_the_same_timeout_is_a_timeout() {
    for message in [
        "cdp read: IO error: Resource temporarily unavailable (os error 11)",
        "cdp read: operation would block (os error 11)",
        "cdp read: Resource temporarily unavailable",
        "cdp read: WouldBlock",
        "cdp read: IO error: os error 11",
        "RENDER_TIMEOUT: the engine did not answer",
        "the connection timed out",
    ] {
        let err = classify_engine_failure(message, "render");
        assert_eq!(
            err.code, "RENDER_TIMEOUT",
            "this failure is a timeout and must carry that code: {message}"
        );
    }
}

#[test]
fn the_other_failures_keep_their_own_codes() {
    // A missing engine is still ENGINE_UNAVAILABLE.
    let err = classify_engine_failure("ENGINE_UNAVAILABLE: no engine", "render");
    assert_eq!(err.code, "ENGINE_UNAVAILABLE");
    let err = classify_engine_failure("spawn: No such file or directory", "render");
    assert_eq!(err.code, "ENGINE_UNAVAILABLE");
    // A version that does not match is still ENGINE_VERSION_MISMATCH.
    let err = classify_engine_failure("engine version mismatch: 1.2 vs 1.3", "render");
    assert_eq!(err.code, "ENGINE_VERSION_MISMATCH");
    // A broken connection is still IO_ERROR.
    let err = classify_engine_failure("cdp read: connection reset by peer", "render");
    assert_eq!(err.code, "IO_ERROR");
    let err = classify_engine_failure("cdp send: broken pipe", "render");
    assert_eq!(err.code, "IO_ERROR");
}

#[test]
fn the_message_is_kept_and_the_operation_is_kept() {
    let err = classify_engine_failure(
        "cdp read: IO error: Resource temporarily unavailable (os error 11)",
        "render",
    );
    assert_eq!(err.operation, "render");
    assert!(
        err.message.contains("Resource temporarily unavailable"),
        "the message must say what happened: {}",
        err.message
    );
}
