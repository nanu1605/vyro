//! The window's look (P25). The page applies the theme itself (`src/themes.ts`); the app only
//! keeps the choice in the settings and paints the window in the theme's background, so a light
//! theme does not open on a dark frame. Unknown names (a newer version's settings) fall back to
//! the defaults instead of resetting the whole settings file.

use std::sync::{Mutex, OnceLock};

use serde::{Deserialize, Serialize};
use tauri::window::{Color, Effect, EffectsBuilder};
use tauri::{AppHandle, Emitter, Manager};

/// A settings enum read from its camelCase name; an unknown name gives the default.
macro_rules! named {
    ($(#[$doc:meta])* $name:ident { $default:ident = $_d:literal $(, $variant:ident = $vname:literal)* $(,)? }) => {
        $(#[$doc])*
        #[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
        #[serde(rename_all = "camelCase", from = "String")]
        pub enum $name {
            #[default]
            $default,
            $($variant,)*
        }

        impl From<String> for $name {
            fn from(s: String) -> Self {
                match s.as_str() {
                    $($vname => Self::$variant,)*
                    _ => Self::$default,
                }
            }
        }
    };
}

/// The theme (3.0): Dark, Light, or Auto, which follows Windows' app mode. The themes before 3.0
/// read as the nearest: Daylight as Light, the dark ones (Midnight, AMOLED, Cyber, Glass,
/// Minimal) as Dark; an unknown name as Dark.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", from = "String")]
pub enum Theme {
    #[default]
    Dark,
    Light,
    Auto,
}

impl From<String> for Theme {
    fn from(s: String) -> Self {
        match s.as_str() {
            "light" | "daylight" => Self::Light,
            "auto" => Self::Auto,
            _ => Self::Dark,
        }
    }
}

named!(
    /// The glass behind a see-through window (3.0): Windows' Acrylic, frosted, or nothing, so the
    /// apps behind show sharp.
    GlassKind { Frosted = "frosted", Clear = "clear" }
);

named!(
    /// Where the accent comes from (3.0): the colour picked, Windows' own accent colour, or the
    /// window behind Clokrix. The picked colour stays the fallback of the other two.
    AccentFrom { Pick = "pick", Windows = "windows", Behind = "behind" }
);

/// How see-through the window's background is, in %, at most (3.0); the page keeps its own
/// colour at 100 minus this.
pub const TRANSPARENCY_MAX: u8 = 80;
/// The default: the apps behind show as moving colour, and text stays readable.
pub const TRANSPARENCY_DEFAULT: u8 = 50;

/// The background transparency as saved: a number, at most [`TRANSPARENCY_MAX`]; anything else
/// is the default.
pub fn transparency<'de, D>(d: D) -> Result<u8, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let v = serde_json::Value::deserialize(d)?;
    Ok(v.as_u64().map_or(TRANSPARENCY_DEFAULT, |n| {
        n.min(u64::from(TRANSPARENCY_MAX)) as u8
    }))
}

/// `Theme`: the theme's own accent. `Custom`: any colour (1.3), kept as `#rrggbb` in lowercase;
/// the page works out the shade text takes from it. An older version reads a colour as an
/// unknown name and falls back to `Theme`.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(from = "String", into = "String")]
pub enum Accent {
    #[default]
    Theme,
    Cyan,
    Blue,
    Violet,
    Magenta,
    Green,
    Custom(String),
}

impl From<String> for Accent {
    fn from(s: String) -> Self {
        match s.as_str() {
            "theme" => Self::Theme,
            "cyan" => Self::Cyan,
            "blue" => Self::Blue,
            "violet" => Self::Violet,
            "magenta" => Self::Magenta,
            "green" => Self::Green,
            _ if is_colour(&s) => Self::Custom(s.to_ascii_lowercase()),
            _ => Self::Theme,
        }
    }
}

impl From<Accent> for String {
    fn from(a: Accent) -> Self {
        match a {
            Accent::Theme => "theme".into(),
            Accent::Cyan => "cyan".into(),
            Accent::Blue => "blue".into(),
            Accent::Violet => "violet".into(),
            Accent::Magenta => "magenta".into(),
            Accent::Green => "green".into(),
            Accent::Custom(c) => c,
        }
    }
}

/// `#rrggbb`.
fn is_colour(s: &str) -> bool {
    s.len() == 7 && s.starts_with('#') && s.bytes().skip(1).all(|b| b.is_ascii_hexdigit())
}

named!(
    /// Which tab the window opens on, at launch and when opened from the tray.
    OpenOn { Dashboard = "dashboard", Last = "last" }
);

/// Emitted when the window is shown after being hidden in the tray, so the page can go back to
/// the Dashboard.
pub const OPENED_EVENT: &str = "window-opened";

/// Asks the main window to show a view (a desktop widget's "Edit…" opens Widgets).
pub const OPEN_VIEW_EVENT: &str = "open-view";

/// Dark or Light: Auto as Windows' app mode is now (`dark`).
pub fn resolve(theme: Theme, dark: bool) -> Theme {
    match theme {
        Theme::Auto if dark => Theme::Dark,
        Theme::Auto => Theme::Light,
        t => t,
    }
}

/// The theme's page background (the same as `src/themes.ts`, checked by its tests); Auto as
/// Windows' app mode is now (`dark`).
pub fn background(theme: Theme, dark: bool) -> (u8, u8, u8) {
    match resolve(theme, dark) {
        Theme::Light => (0xee, 0xf1, 0xf5),
        // Auto is never left after `resolve`.
        Theme::Dark | Theme::Auto => (0x0a, 0x0d, 0x12),
    }
}

/// The first Windows build whose own Acrylic (a system backdrop) window-vibrancy uses (2.5). On
/// older builds its Acrylic is an older effect that is slow to drag and resize, so Clokrix's
/// window stays opaque there.
const ACRYLIC_BUILD: u32 = 22_523;

/// Windows' build, read once.
fn windows_build() -> u32 {
    static BUILD: OnceLock<u32> = OnceLock::new();
    *BUILD.get_or_init(clokrix_core::sysinfo::windows_build)
}

/// The window is see-through (2.5; always, from 3.0): from build 22523, while Windows' own
/// Transparency effects are on. That switch is Windows' accessibility setting, not Clokrix's.
pub fn see_through(build: u32, transparency: bool) -> bool {
    build >= ACRYLIC_BUILD && transparency
}

/// The window can be see-through here: Windows from build 22523, or a Mac (3.1), whose own
/// vibrancy is the Frosted glass.
fn can_see_through() -> bool {
    cfg!(target_os = "macos") || windows_build() >= ACRYLIC_BUILD
}

/// Frosted glass: Windows' Acrylic, or a Mac's vibrancy blending what is behind the window, kept
/// on while the window is not the front one (macOS dims it otherwise).
fn frost() -> tauri::utils::config::WindowEffectsConfig {
    #[cfg(target_os = "macos")]
    return EffectsBuilder::new()
        .effect(Effect::UnderWindowBackground)
        .state(tauri::window::EffectState::Active)
        .build();
    #[cfg(not(target_os = "macos"))]
    EffectsBuilder::new().effect(Effect::Acrylic).build()
}

/// The window's glass, as the page needs it (`window-look`, `window_look`).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowLook {
    /// The window is see-through: Windows' Acrylic behind it, or nothing (Clear).
    pub see_through: bool,
    /// Windows' own Transparency effects are on; off makes Clokrix's surfaces solid.
    pub transparency: bool,
}

/// Emitted with the [`WindowLook`] when it changes.
pub const WINDOW_LOOK_EVENT: &str = "window-look";

/// What was last put on the window.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Painted {
    /// The theme chosen, and as shown (Auto resolved).
    theme: Theme,
    shown: Theme,
    kind: GlassKind,
    look: WindowLook,
}

impl Painted {
    /// Windows' Acrylic is behind the window.
    fn frosted(self) -> bool {
        self.look.see_through && self.kind == GlassKind::Frosted
    }
}

static LAST: Mutex<Option<Painted>> = Mutex::new(None);

/// The main window, from `tauri.conf.json` (which leaves it to this): able to be see-through
/// only where Windows has its own Acrylic, so a window on an older Windows is exactly 2.4's.
pub fn main_window(app: &AppHandle) -> tauri::Result<()> {
    let Some(config) = app.config().app.windows.iter().find(|w| w.label == "main") else {
        return Ok(());
    };
    tauri::WebviewWindowBuilder::from_config(app, config)?
        .transparent(can_see_through())
        .build()?;
    Ok(())
}

/// Paints the main window in the theme's background, with a title bar to match; see-through
/// when [`see_through`] holds (2.5), over Windows' Acrylic (Frosted) or over nothing (Clear,
/// 3.0). Tells the page when that changes.
pub fn paint(app: &AppHandle, theme: Theme, kind: GlassKind) {
    let transparency = clokrix_core::sysinfo::transparency_effects();
    let look = WindowLook {
        see_through: if cfg!(target_os = "macos") {
            transparency
        } else {
            see_through(windows_build(), transparency)
        },
        transparency,
    };
    let Some(w) = app.get_webview_window("main") else {
        return;
    };
    let mut last = clokrix_core::lock(&LAST);
    // Acrylic's tint follows the title bar's dark or light; Auto leaves both to Windows. Set
    // first, so Auto reads Windows' own mode below, not the one set before.
    if last.is_none_or(|l| l.theme != theme) {
        let bar = match theme {
            Theme::Light => Some(tauri::Theme::Light),
            Theme::Dark => Some(tauri::Theme::Dark),
            Theme::Auto => None,
        };
        if let Err(e) = w.set_theme(bar) {
            log::debug!("title bar theme: {e}");
        }
    }
    let dark = w.theme().map_or(true, |t| t != tauri::Theme::Light);
    let now = Painted {
        theme,
        shown: resolve(theme, dark),
        kind,
        look,
    };
    let before = last.replace(now);
    drop(last);
    // Nothing changed (another setting, or the window got focus again): nothing to do.
    if before == Some(now) {
        return;
    }
    // The effect only when it changes: none was there to start with.
    let frosted = now.frosted();
    if before.map_or(frosted, |b| b.frosted() != frosted) {
        let effects = frosted.then(frost);
        if let Err(e) = w.set_effects(effects) {
            log::debug!("window effects: {e}");
        }
    }
    // Clear behind a see-through page, so the Acrylic or the desktop shows; else the theme's
    // background.
    let (r, g, b) = background(now.shown, dark);
    let colour = if look.see_through {
        Color(0, 0, 0, 0)
    } else {
        Color(r, g, b, 255)
    };
    if let Err(e) = w.set_background_color(Some(colour)) {
        log::debug!("window colour: {e}");
    }
    if before.map(|b| b.look) != Some(look) {
        if let Err(e) = app.emit(WINDOW_LOOK_EVENT, look) {
            log::debug!("emit {WINDOW_LOOK_EVENT}: {e}");
        }
    }
}

/// Paints the window again from the settings, as Windows' Transparency effects or its app mode
/// may have changed (the window got focus, or Windows changed mode).
pub fn refresh(app: &AppHandle) {
    if let Some(store) = app.try_state::<crate::tray::SettingsStore>() {
        let s = store.get();
        paint(app, s.theme, s.glass_kind);
    }
    // Windows' accent colour too (3.0), which the accent may follow.
    crate::accent::recheck(app);
}

/// The window's glass now, for the page's first paint.
#[tauri::command]
pub fn window_look() -> WindowLook {
    clokrix_core::lock(&LAST).map_or(
        WindowLook {
            see_through: false,
            transparency: true,
        },
        |p| p.look,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 2.5, and always from 3.0: see-through only on a Windows with its own Acrylic, with its
    /// Transparency effects on.
    #[test]
    fn the_window_is_see_through_only_where_it_should_be() {
        assert!(!see_through(22_522, true));
        assert!(see_through(22_523, true));
        assert!(see_through(26_100, true));
        assert!(!see_through(26_100, false));
        assert!(!see_through(0, true));
        assert_eq!(
            serde_json::to_string(&WindowLook {
                see_through: true,
                transparency: true
            })
            .unwrap(),
            r#"{"seeThrough":true,"transparency":true}"#
        );
    }

    /// 3.0: Dark, Light and Auto; the themes before read as the nearest, and Auto shows as
    /// Windows' app mode.
    #[test]
    fn the_themes_before_3_0_read_as_dark_or_light() {
        for (name, theme) in [
            ("midnight", Theme::Dark),
            ("amoled", Theme::Dark),
            ("cyber", Theme::Dark),
            ("glass", Theme::Dark),
            ("minimal", Theme::Dark),
            ("daylight", Theme::Light),
            ("dark", Theme::Dark),
            ("light", Theme::Light),
            ("auto", Theme::Auto),
        ] {
            let t: Theme = serde_json::from_str(&format!("\"{name}\"")).unwrap();
            assert_eq!(t, theme, "{name}");
        }
        assert_eq!(resolve(Theme::Auto, true), Theme::Dark);
        assert_eq!(resolve(Theme::Auto, false), Theme::Light);
        assert_eq!(resolve(Theme::Light, true), Theme::Light);
        assert_eq!(
            background(Theme::Auto, false),
            background(Theme::Light, true)
        );
        assert_eq!(
            background(Theme::Auto, true),
            background(Theme::Dark, false)
        );
    }

    /// 3.0: the transparency as saved, at most 80 %; anything else is the default.
    #[test]
    fn the_transparency_is_kept_in_range() {
        #[derive(Deserialize)]
        struct T(#[serde(deserialize_with = "transparency")] u8);
        let read = |s: &str| serde_json::from_str::<T>(s).unwrap().0;
        assert_eq!(read("0"), 0);
        assert_eq!(read("35"), 35);
        assert_eq!(read("80"), 80);
        assert_eq!(read("200"), TRANSPARENCY_MAX);
        assert_eq!(read("-5"), TRANSPARENCY_DEFAULT);
        assert_eq!(read("\"lots\""), TRANSPARENCY_DEFAULT);
        let k: GlassKind = serde_json::from_str("\"clear\"").unwrap();
        assert_eq!(k, GlassKind::Clear);
        let k: GlassKind = serde_json::from_str("\"misty\"").unwrap();
        assert_eq!(k, GlassKind::Frosted);
        let a: AccentFrom = serde_json::from_str("\"behind\"").unwrap();
        assert_eq!(a, AccentFrom::Behind);
        let a: AccentFrom = serde_json::from_str("\"wallpaper\"").unwrap();
        assert_eq!(a, AccentFrom::Pick);
    }

    #[test]
    fn unknown_names_fall_back() {
        let t: Theme = serde_json::from_str("\"aurora\"").unwrap();
        assert_eq!(t, Theme::Dark);
        let a: Accent = serde_json::from_str("\"gold\"").unwrap();
        assert_eq!(a, Accent::Theme);
        let o: OpenOn = serde_json::from_str("\"last\"").unwrap();
        assert_eq!(o, OpenOn::Last);
        // Every name reads back as itself.
        for t in [Theme::Dark, Theme::Light, Theme::Auto] {
            let json = serde_json::to_string(&t).unwrap();
            assert_eq!(serde_json::from_str::<Theme>(&json).unwrap(), t, "{json}");
        }
        for a in [
            Accent::Theme,
            Accent::Cyan,
            Accent::Blue,
            Accent::Violet,
            Accent::Magenta,
            Accent::Green,
        ] {
            let json = serde_json::to_string(&a).unwrap();
            assert_eq!(serde_json::from_str::<Accent>(&json).unwrap(), a, "{json}");
        }
        assert_eq!(serde_json::to_string(&OpenOn::Last).unwrap(), "\"last\"");
    }

    /// 1.3: any colour, kept as `#rrggbb` in lowercase; anything else that is not a name falls
    /// back to the theme's own.
    #[test]
    fn a_custom_accent_is_any_colour() {
        let a: Accent = serde_json::from_str("\"#1A237E\"").unwrap();
        assert_eq!(a, Accent::Custom("#1a237e".into()));
        assert_eq!(serde_json::to_string(&a).unwrap(), "\"#1a237e\"");
        for bad in [
            "\"#12345\"",
            "\"#1234567\"",
            "\"#gg0000\"",
            "\"1a237e\"",
            "\"red\"",
        ] {
            assert_eq!(
                serde_json::from_str::<Accent>(bad).unwrap(),
                Accent::Theme,
                "{bad}"
            );
        }
    }
}

/// My PC (P23): drawn in 3-D or as a flat plan, and the owner's corrections to each GPU's shape
/// by card key. The UI checks the shapes; they are kept as written, so a newer shape loads
/// unchanged.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct MyPc {
    pub three_d: bool,
    pub gpu_shapes: std::collections::BTreeMap<String, serde_json::Value>,
    /// Desktop or laptop model (1.1): `Auto` follows what the firmware says.
    pub form: Form,
}

named!(
    /// My PC's model: as the firmware says, or the owner's pick when it says wrong.
    Form { Auto = "auto", Desktop = "desktop", Laptop = "laptop" }
);

impl Default for MyPc {
    fn default() -> Self {
        Self {
            three_d: true,
            gpu_shapes: std::collections::BTreeMap::new(),
            form: Form::Auto,
        }
    }
}

/// Reads a settings section, falling back to its default when it does not parse, so one
/// damaged section never resets the whole file.
pub fn lenient<'de, D, T>(d: D) -> Result<T, D::Error>
where
    D: serde::Deserializer<'de>,
    T: serde::de::DeserializeOwned + Default,
{
    let v = serde_json::Value::deserialize(d)?;
    Ok(serde_json::from_value(v).unwrap_or_default())
}
