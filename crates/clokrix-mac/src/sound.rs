//! A Mac's speakers and microphones as Clokrix names them (3.2). CoreAudio keeps one device for
//! both directions of a headset, so each direction gets its own id: `out:` or `in:` and the
//! device's UID.

/// One direction of a sound device.
#[derive(Debug, Clone, PartialEq)]
pub struct Port {
    /// `out:<uid>` or `in:<uid>`.
    pub id: String,
    pub name: String,
    pub output: bool,
    /// macOS's default for its direction.
    pub default: bool,
    /// 0–100; `None` where the device has no volume of its own (some digital outputs).
    pub volume: Option<u8>,
    pub muted: Option<bool>,
}

pub fn port_id(output: bool, uid: &str) -> String {
    format!("{}:{uid}", if output { "out" } else { "in" })
}

/// The direction and UID an id names.
pub fn split_id(id: &str) -> Option<(bool, &str)> {
    let (dir, uid) = id.split_once(':')?;
    let output = match dir {
        "out" => true,
        "in" => false,
        _ => return None,
    };
    (!uid.is_empty() && uid.len() <= 512 && !uid.chars().any(char::is_control))
        .then_some((output, uid))
}

/// CoreAudio's 0.0–1.0 as a percentage.
pub fn percent(scalar: f32) -> u8 {
    (scalar.clamp(0.0, 1.0) * 100.0).round() as u8
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_name_a_direction() {
        let id = port_id(true, "BuiltInSpeakerDevice");
        assert_eq!(id, "out:BuiltInSpeakerDevice");
        assert_eq!(split_id(&id), Some((true, "BuiltInSpeakerDevice")));
        // UIDs may hold colons of their own.
        assert_eq!(
            split_id("in:AppleUSBAudioEngine:Jabra:1"),
            Some((false, "AppleUSBAudioEngine:Jabra:1"))
        );
        assert_eq!(split_id("both:x"), None);
        assert_eq!(split_id("out:"), None);
        assert_eq!(percent(0.504), 50);
        assert_eq!(percent(1.7), 100);
    }
}
