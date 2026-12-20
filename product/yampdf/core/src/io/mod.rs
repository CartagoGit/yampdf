//! IO domain: explicit atomic saves, and the guards that own what is started.
pub mod process_guard;
pub mod save_service;
pub(crate) mod source_reader_service;
pub(crate) mod verified_download_service;
pub(crate) mod user_cache_service;
#[cfg(windows)]
pub(crate) mod windows_browser_service;

#[cfg(target_os = "linux")]
pub mod worker_supervisor_service;
