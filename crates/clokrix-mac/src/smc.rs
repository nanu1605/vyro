//! The System Management Controller's keys (3.1): four-letter names, each with a type and a few
//! bytes. Temperatures, fans and the Mac's power are read here, never written. On Apple silicon
//! most values are `flt ` (a little-endian f32); older types are big-endian integers and fixed
//! point. Which keys a Mac has differs by model, so they are listed once and picked by name.

/// A key's four letters as the SMC numbers them (big-endian).
pub fn fourcc(name: &str) -> Option<u32> {
    let b = name.as_bytes();
    (b.len() == 4 && b.iter().all(|c| c.is_ascii_graphic() || *c == b' '))
        .then(|| u32::from_be_bytes([b[0], b[1], b[2], b[3]]))
}

/// The four letters of a key or type.
pub fn name_of(code: u32) -> String {
    code.to_be_bytes().iter().map(|&b| b as char).collect()
}

/// A key's value as a number, by its type; `None` for types that are not numbers, or bytes too
/// few for the type.
pub fn decode(kind: &str, bytes: &[u8]) -> Option<f64> {
    let be = |n: usize| -> Option<u64> {
        let b = bytes.get(..n)?;
        Some(b.iter().fold(0u64, |acc, &x| (acc << 8) | u64::from(x)))
    };
    let v = match kind {
        "flt " => f64::from(f32::from_le_bytes(bytes.get(..4)?.try_into().ok()?)),
        "ui8 " | "flag" => be(1)? as f64,
        "ui16" => be(2)? as f64,
        "ui32" => be(4)? as f64,
        "ui64" => be(8)? as f64,
        "si8 " => f64::from(*bytes.first()? as i8),
        "si16" => f64::from(be(2)? as u16 as i16),
        "si32" => f64::from(be(4)? as u32 as i32),
        // Signed, 7 integer bits and 8 of fraction.
        "sp78" => f64::from(be(2)? as u16 as i16) / 256.0,
        // Unsigned, 14 and 2.
        "fpe2" => be(2)? as f64 / 4.0,
        // Unsigned, 8 and 8.
        "fp88" => be(2)? as f64 / 256.0,
        // A 64-bit little-endian value, 48 integer bits and 16 of fraction.
        "ioft" => u64::from_le_bytes(bytes.get(..8)?.try_into().ok()?) as f64 / 65536.0,
        _ => return None,
    };
    v.is_finite().then_some(v)
}

/// What a temperature key measures, from its name: the CPU's cores (`Tp`, `Te` and M3's `Tf`
/// clusters), the GPU (`Tg`), or neither.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TempKind {
    Cpu,
    Gpu,
    Other,
}

pub fn temp_kind(key: &str) -> Option<TempKind> {
    let k = key.as_bytes();
    if k.len() != 4 || k[0] != b'T' {
        return None;
    }
    Some(match k[1] {
        b'p' | b'e' | b'f' => TempKind::Cpu,
        b'g' => TempKind::Gpu,
        _ => TempKind::Other,
    })
}

/// A temperature worth showing: sensors that are absent read 0 or nonsense.
pub fn plausible_temp(c: f64) -> bool {
    (5.0..=125.0).contains(&c)
}

/// A fan's keys: `F0Ac` (now), `F0Mn` and `F0Mx` (its range), for fan `i`.
pub fn fan_keys(i: u8) -> [String; 3] {
    ["Ac", "Mn", "Mx"].map(|s| format!("F{i}{s}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_round_trip() {
        let k = fourcc("TC0P").unwrap();
        assert_eq!(k, 0x5443_3050);
        assert_eq!(name_of(k), "TC0P");
        assert_eq!(fourcc("flt "), Some(0x666c_7420));
        assert_eq!(fourcc("TOOLONG"), None);
        assert_eq!(fourcc("T\u{1}00"), None);
    }

    #[test]
    fn decodes_each_type() {
        assert_eq!(decode("flt ", &45.5f32.to_le_bytes()), Some(45.5));
        assert_eq!(decode("ui8 ", &[2]), Some(2.0));
        assert_eq!(decode("ui16", &[0x05, 0xdc]), Some(1500.0));
        assert_eq!(decode("ui32", &[0, 0, 0x0a, 0x3c]), Some(2620.0));
        assert_eq!(decode("si16", &[0xff, 0xfe]), Some(-2.0));
        // 0x2d80 = 45.5 °C in sp78.
        assert_eq!(decode("sp78", &[0x2d, 0x80]), Some(45.5));
        // 1200 rpm as fpe2: 1200 * 4 = 0x12c0.
        assert_eq!(decode("fpe2", &[0x12, 0xc0]), Some(1200.0));
        assert_eq!(decode("ioft", &(3u64 << 16).to_le_bytes()), Some(3.0));
        assert_eq!(decode("flt ", &[0, 0]), None);
        assert_eq!(decode("ch8*", b"abcd"), None);
        assert_eq!(decode("flt ", &f32::NAN.to_le_bytes()), None);
    }

    #[test]
    fn sorts_temperature_keys() {
        assert_eq!(temp_kind("Tp01"), Some(TempKind::Cpu));
        assert_eq!(temp_kind("Te05"), Some(TempKind::Cpu));
        assert_eq!(temp_kind("Tf04"), Some(TempKind::Cpu));
        assert_eq!(temp_kind("Tg0f"), Some(TempKind::Gpu));
        assert_eq!(temp_kind("TB0T"), Some(TempKind::Other));
        assert_eq!(temp_kind("F0Ac"), None);
        assert!(plausible_temp(48.0) && !plausible_temp(0.0) && !plausible_temp(200.0));
        assert_eq!(fan_keys(1), ["F1Ac", "F1Mn", "F1Mx"]);
    }
}
