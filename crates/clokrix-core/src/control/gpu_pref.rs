//! Graphics settings as Windows Settings → System → Display → Graphics keeps them: under
//! `HKCU\Software\Microsoft\DirectX\UserGpuPreferences`, one string value per program, named by
//! its full path, like `GpuPreference=2;SwapEffectUpgradeEnable=0;`; and the defaults for every
//! program in the value `DirectXUserGlobalSettings`. Keys Clokrix does not know (Auto HDR, a
//! specific card) are kept as they were.

use super::GpuChoice;

/// The registry key, under HKEY_CURRENT_USER.
pub const KEY: &str = r"Software\Microsoft\DirectX\UserGpuPreferences";
/// The value holding the defaults for every program.
pub const DEFAULTS: &str = "DirectXUserGlobalSettings";

const GPU: &str = "GpuPreference";
const WINDOWED: &str = "SwapEffectUpgradeEnable";
const VRR: &str = "VRROptimizeEnable";

/// `k=v;k=v;` as pairs, in order; empty pieces are skipped.
pub fn parse(s: &str) -> Vec<(String, String)> {
    s.split(';')
        .filter_map(|p| {
            let (k, v) = p.split_once('=')?;
            let k = k.trim();
            (!k.is_empty()).then(|| (k.to_owned(), v.trim().to_owned()))
        })
        .collect()
}

/// Pairs back as Windows writes them: each `k=v;`.
pub fn render(pairs: &[(String, String)]) -> String {
    pairs.iter().map(|(k, v)| format!("{k}={v};")).collect()
}

fn get<'a>(pairs: &'a [(String, String)], key: &str) -> Option<&'a str> {
    pairs
        .iter()
        .find(|(k, _)| k.eq_ignore_ascii_case(key))
        .map(|(_, v)| v.as_str())
}

/// Sets `key` to `value`, in its place if there, else at the end; `None` removes it.
fn put(pairs: &mut Vec<(String, String)>, key: &str, value: Option<String>) {
    let at = pairs.iter().position(|(k, _)| k.eq_ignore_ascii_case(key));
    match (at, value) {
        (Some(i), Some(v)) => pairs[i].1 = v,
        (None, Some(v)) => pairs.push((key.to_owned(), v)),
        (Some(i), None) => {
            pairs.remove(i);
        }
        (None, None) => {}
    }
}

fn flag(pairs: &[(String, String)], key: &str) -> Option<bool> {
    match get(pairs, key)? {
        "1" => Some(true),
        "0" => Some(false),
        _ => None,
    }
}

fn bit(on: bool) -> String {
    (if on { "1" } else { "0" }).to_owned()
}

/// A program's card and its two overrides, from its value (`None`: it has none).
pub fn read_app(value: Option<&str>) -> (GpuChoice, Option<bool>, Option<bool>) {
    let pairs = parse(value.unwrap_or(""));
    let gpu = match get(&pairs, GPU) {
        Some("1") => GpuChoice::Saving,
        Some("2") => GpuChoice::Performance,
        _ => GpuChoice::Auto,
    };
    (gpu, flag(&pairs, WINDOWED), flag(&pairs, VRR))
}

/// The program's new value from its old one: its card always (0 for Windows decides, as Windows
/// Settings writes it), the overrides where given, everything else kept.
pub fn app_value(
    old: Option<&str>,
    gpu: GpuChoice,
    windowed: Option<bool>,
    vrr: Option<bool>,
) -> String {
    let mut pairs = parse(old.unwrap_or(""));
    let g = match gpu {
        GpuChoice::Auto => "0",
        GpuChoice::Saving => "1",
        GpuChoice::Performance => "2",
    };
    put(&mut pairs, WINDOWED, windowed.map(bit));
    put(&mut pairs, VRR, vrr.map(bit));
    put(&mut pairs, GPU, Some(g.to_owned()));
    render(&pairs)
}

/// The defaults: optimisations for windowed games and variable refresh rate. A key not there
/// reads as off.
pub fn read_defaults(value: Option<&str>) -> (bool, bool) {
    let pairs = parse(value.unwrap_or(""));
    (
        flag(&pairs, WINDOWED).unwrap_or(false),
        flag(&pairs, VRR).unwrap_or(false),
    )
}

pub fn defaults_value(old: Option<&str>, windowed: bool, vrr: bool) -> String {
    let mut pairs = parse(old.unwrap_or(""));
    put(&mut pairs, WINDOWED, Some(bit(windowed)));
    put(&mut pairs, VRR, Some(bit(vrr)));
    render(&pairs)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_windows_writes() {
        assert_eq!(read_app(None), (GpuChoice::Auto, None, None));
        assert_eq!(
            read_app(Some("GpuPreference=2;")),
            (GpuChoice::Performance, None, None)
        );
        assert_eq!(
            read_app(Some(
                "SwapEffectUpgradeEnable=0;VRROptimizeEnable=1;GpuPreference=1;"
            )),
            (GpuChoice::Saving, Some(false), Some(true))
        );
        assert_eq!(
            read_app(Some("GpuPreference=0;")),
            (GpuChoice::Auto, None, None)
        );
        assert_eq!(
            read_defaults(Some("SwapEffectUpgradeEnable=1;")),
            (true, false)
        );
        assert_eq!(read_defaults(None), (false, false));
    }

    #[test]
    fn writes_keep_what_it_does_not_know() {
        let old = "AutoHDREnable=1;GpuPreference=2;";
        let new = app_value(Some(old), GpuChoice::Saving, Some(true), None);
        assert_eq!(
            new,
            "AutoHDREnable=1;GpuPreference=1;SwapEffectUpgradeEnable=1;"
        );
        assert_eq!(read_app(Some(&new)), (GpuChoice::Saving, Some(true), None));
        // An override back to the default goes.
        let back = app_value(Some(&new), GpuChoice::Saving, None, None);
        assert_eq!(back, "AutoHDREnable=1;GpuPreference=1;");
        assert_eq!(
            app_value(None, GpuChoice::Auto, None, None),
            "GpuPreference=0;"
        );
        assert_eq!(
            defaults_value(Some("AutoHDREnable=0;"), true, true),
            "AutoHDREnable=0;SwapEffectUpgradeEnable=1;VRROptimizeEnable=1;"
        );
    }

    #[test]
    fn odd_strings_parse_safely() {
        assert!(parse("").is_empty());
        assert_eq!(
            parse(";;=1;GpuPreference = 2 ;x"),
            vec![("GpuPreference".to_owned(), "2".to_owned())]
        );
        assert_eq!(read_app(Some("gpupreference=2")).0, GpuChoice::Performance);
    }
}
