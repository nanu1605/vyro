//! "Start with Windows": a per-user `Run` entry that starts the app in the tray at sign-in. The
//! app runs unelevated (the sensor service does the privileged reads), so neither a scheduled
//! task nor a UAC prompt is involved. Versions before the service used an elevated scheduled
//! task named [`LEGACY_TASK_NAME`]; the MSI removes it.

/// `HKCU` key holding per-user startup commands.
pub const RUN_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
/// Value name under [`RUN_KEY`].
pub const VALUE_NAME: &str = "Clokrix";
/// The value's name before the rename to Clokrix (2.2): carried over by [`carry_over`].
pub const LEGACY_VALUE_NAME: &str = "Vyro";
/// Command-line flag: start hidden in the tray.
pub const MINIMIZED_ARG: &str = "--minimized";
/// The elevated logon task of earlier versions (named before the rename to Clokrix, so still
/// "Vyro").
pub const LEGACY_TASK_NAME: &str = "Vyro";

/// The startup command for `exe`.
pub fn command_line(exe: &str) -> String {
    format!("\"{exe}\" {MINIMIZED_ARG}")
}

#[cfg(windows)]
mod win {
    use super::{command_line, LEGACY_VALUE_NAME, RUN_KEY, VALUE_NAME};
    use crate::winutil::{delete_value, set_string, Key, HKEY_CURRENT_USER};

    pub fn is_enabled() -> bool {
        Key::open(HKEY_CURRENT_USER, RUN_KEY)
            .and_then(|k| k.string(VALUE_NAME))
            .is_some()
    }

    pub fn enable() -> Result<(), String> {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        set_string(
            HKEY_CURRENT_USER,
            RUN_KEY,
            VALUE_NAME,
            &command_line(&exe.to_string_lossy()),
        )
        .map_err(|e| e.to_string())
    }

    pub fn disable() -> Result<(), String> {
        if !is_enabled() {
            return Ok(());
        }
        delete_value(HKEY_CURRENT_USER, RUN_KEY, VALUE_NAME).map_err(|e| e.to_string())
    }

    /// "Start with Windows" as Vyro left it (2.2): its entry, which names Vyro's removed exe,
    /// becomes this app's (unless that is there already) and goes. `Ok(true)`: it was on.
    pub fn carry_over() -> Result<bool, String> {
        let on = Key::open(HKEY_CURRENT_USER, RUN_KEY)
            .and_then(|k| k.string(LEGACY_VALUE_NAME))
            .is_some();
        if !on {
            return Ok(false);
        }
        if !is_enabled() {
            enable()?;
        }
        delete_value(HKEY_CURRENT_USER, RUN_KEY, LEGACY_VALUE_NAME).map_err(|e| e.to_string())?;
        Ok(true)
    }
}

#[cfg(windows)]
pub use win::{carry_over, disable, enable, is_enabled};

/// A Mac's (3.1): a launchd agent of the user's own, which macOS starts at login, the app hidden
/// in the menu bar. Named by the app's identifier.
pub const MAC_AGENT: &str = "app.clokrix.monitor";

/// The agent's property list for `exe`, as launchd reads it.
pub fn launch_agent(exe: &str) -> String {
    let exe = exe
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>{MAC_AGENT}</string>
  <key>ProgramArguments</key>
  <array>
    <string>{exe}</string>
    <string>{MINIMIZED_ARG}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>ProcessType</key>
  <string>Interactive</string>
</dict>
</plist>
"#
    )
}

#[cfg(target_os = "macos")]
mod mac {
    use super::{launch_agent, MAC_AGENT};
    use std::path::PathBuf;

    fn path() -> Result<PathBuf, String> {
        let home = std::env::var_os("HOME").ok_or("no home folder")?;
        Ok(PathBuf::from(home)
            .join("Library/LaunchAgents")
            .join(format!("{MAC_AGENT}.plist")))
    }

    pub fn is_enabled() -> bool {
        path().is_ok_and(|p| p.is_file())
    }

    pub fn enable() -> Result<(), String> {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let p = path()?;
        if let Some(dir) = p.parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        std::fs::write(&p, launch_agent(&exe.to_string_lossy())).map_err(|e| e.to_string())
    }

    pub fn disable() -> Result<(), String> {
        match std::fs::remove_file(path()?) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
            _ => Ok(()),
        }
    }

    /// Nothing to carry over: there was no Vyro for the Mac.
    pub fn carry_over() -> Result<bool, String> {
        Ok(false)
    }
}

#[cfg(target_os = "macos")]
pub use mac::{carry_over, disable, enable, is_enabled};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_macs_login_agent_starts_the_app_hidden() {
        let p = launch_agent("/Applications/Clokrix & Co.app/Contents/MacOS/clokrix");
        assert!(p.contains("<string>app.clokrix.monitor</string>"));
        assert!(p.contains(
            "<string>/Applications/Clokrix &amp; Co.app/Contents/MacOS/clokrix</string>"
        ));
        assert!(p.contains("<string>--minimized</string>"));
        assert!(p.contains("<key>RunAtLoad</key>\n  <true/>"));
    }

    #[test]
    fn starts_the_exe_quoted_and_minimized() {
        assert_eq!(
            command_line(r"C:\Program Files\Clokrix\clokrix.exe"),
            r#""C:\Program Files\Clokrix\clokrix.exe" --minimized"#
        );
    }
}
