//! Running macOS's own commands (3.2): plainly, or behind macOS's password window for what
//! only an administrator changes. The command line is built here from fixed paths and checked
//! values, each quoted for the shell, and reaches the script as an argument: nothing a value
//! holds is ever read as AppleScript or as a shell command.

/// The commands Clokrix runs behind the password window, by their full paths.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Tool {
    Pmset,
    Networksetup,
    Dscacheutil,
    Killall,
}

impl Tool {
    pub fn path(self) -> &'static str {
        match self {
            Tool::Pmset => "/usr/bin/pmset",
            Tool::Networksetup => "/usr/sbin/networksetup",
            Tool::Dscacheutil => "/usr/bin/dscacheutil",
            Tool::Killall => "/usr/bin/killall",
        }
    }
}

/// One word for the shell, in single quotes (a quote inside closes, escapes and reopens).
pub fn sh_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', r"'\''"))
}

/// The commands as one shell line, each run only if the one before succeeded.
pub fn shell_line(cmds: &[(Tool, Vec<String>)]) -> String {
    cmds.iter()
        .map(|(tool, args)| {
            std::iter::once(tool.path().to_owned())
                .chain(args.iter().map(|a| sh_quote(a)))
                .collect::<Vec<_>>()
                .join(" ")
        })
        .collect::<Vec<_>>()
        .join(" && ")
}

/// macOS's password window, then the line as root. `osascript -e SCRIPT <prompt> <line>`.
pub const ADMIN_SCRIPT: &str = "on run argv
do shell script (item 2 of argv) with prompt (item 1 of argv) with administrator privileges
end run";

/// Why `osascript` failed, from its error text.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ScriptError {
    /// The person cancelled the password window (-128).
    Cancelled,
    /// macOS doesn't let Clokrix control that app (-1743, or -10004 for a privilege).
    NotAllowed,
    Other(String),
}

pub fn classify(stderr: &str) -> ScriptError {
    let t = stderr.trim();
    if t.contains("(-128)") || t.contains("User canceled") {
        ScriptError::Cancelled
    } else if t.contains("(-1743)") || t.contains("(-10004)") || t.contains("Not authorized") {
        ScriptError::NotAllowed
    } else {
        // osascript's own prefix, "execution error: …", says nothing of use.
        let t = t
            .split_once("execution error: ")
            .map_or(t, |(_, rest)| rest)
            .trim();
        ScriptError::Other(t.chars().take(200).collect())
    }
}

/// System Events' and Finder's scripts (macOS asks once before Clokrix controls each). Values
/// come in as `argv`.
pub mod scripts {
    /// Each login item: path, name and whether it opens hidden, a line each, tab-separated.
    pub const LOGIN_ITEMS: &str = r#"tell application "System Events"
set out to ""
repeat with i in login items
try
set out to out & (path of i) & tab & (name of i) & tab & ((hidden of i) as text) & linefeed
end try
end repeat
end tell
return out"#;

    /// Removes the login items for the app at `argv` 1.
    pub const LOGIN_ITEM_OFF: &str = r#"on run argv
tell application "System Events" to delete (every login item whose path is (item 1 of argv))
end run"#;

    /// Adds a login item for the app at `argv` 1.
    pub const LOGIN_ITEM_ON: &str = r#"on run argv
tell application "System Events" to make login item at end with properties {path:(item 1 of argv), hidden:false}
end run"#;

    /// Dark ("dark" in `argv` 1) or Light.
    pub const APPEARANCE: &str = r#"on run argv
tell application "System Events" to tell appearance preferences to set dark mode to ((item 1 of argv) is "dark")
end run"#;

    pub const TRASH_COUNT: &str = r#"tell application "Finder" to count items of trash"#;
    pub const TRASH_EMPTY: &str = r#"tell application "Finder" to empty trash"#;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quoting_keeps_every_value_one_word() {
        assert_eq!(sh_quote("Wi-Fi"), "'Wi-Fi'");
        assert_eq!(sh_quote("Bob's iPhone"), r"'Bob'\''s iPhone'");
        assert_eq!(sh_quote("a; rm -rf /"), "'a; rm -rf /'");
        assert_eq!(sh_quote("$(reboot)"), "'$(reboot)'");
        let line = shell_line(&[
            (
                Tool::Networksetup,
                vec!["-setdnsservers".into(), "Wi-Fi".into(), "1.1.1.1".into()],
            ),
            (Tool::Dscacheutil, vec!["-flushcache".into()]),
        ]);
        assert_eq!(
            line,
            "/usr/sbin/networksetup '-setdnsservers' 'Wi-Fi' '1.1.1.1' && /usr/bin/dscacheutil \
             '-flushcache'"
        );
        assert_eq!(
            shell_line(&[(Tool::Killall, vec!["-HUP".into(), "mDNSResponder".into()])]),
            "/usr/bin/killall '-HUP' 'mDNSResponder'"
        );
    }

    #[test]
    fn the_scripts_take_values_only_as_arguments() {
        // Nothing is spliced into a script: each is a constant that reads argv.
        for s in [
            ADMIN_SCRIPT,
            scripts::LOGIN_ITEM_OFF,
            scripts::LOGIN_ITEM_ON,
            scripts::APPEARANCE,
        ] {
            assert!(s.starts_with("on run argv") && s.contains("item 1 of argv"));
        }
        assert!(ADMIN_SCRIPT.contains("with administrator privileges"));
    }

    #[test]
    fn errors_in_words() {
        assert_eq!(
            classify("0:84: execution error: User canceled. (-128)"),
            ScriptError::Cancelled
        );
        assert_eq!(
            classify(
                "execution error: Not authorized to send Apple events to System Events. (-1743)"
            ),
            ScriptError::NotAllowed
        );
        assert_eq!(
            classify("0:30: execution error: networksetup: not found (1)"),
            ScriptError::Other("networksetup: not found (1)".into())
        );
    }
}
