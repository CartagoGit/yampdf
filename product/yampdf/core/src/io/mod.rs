//! IO domain: explicit atomic saves, and the guards that own what is started.
pub mod process_guard;
pub mod save_service;
#[cfg(windows)]
pub(crate) mod windows_browser_service;

#[cfg(target_os = "linux")]
pub mod worker_supervisor_service;
