//! CoreFoundation values to the crate's [`Value`].

use objc2_core_foundation::{
    CFArray, CFBoolean, CFData, CFDictionary, CFNumber, CFRetained, CFString, CFType,
};

use crate::value::{Dict, Value};

/// A CoreFoundation value as plain Rust; `None` for kinds the crate does not read (dates, sets).
pub fn value(v: &CFType) -> Option<Value> {
    if let Some(s) = v.downcast_ref::<CFString>() {
        return Some(Value::Str(s.to_string()));
    }
    if let Some(b) = v.downcast_ref::<CFBoolean>() {
        return Some(Value::Bool(b.as_bool()));
    }
    if let Some(n) = v.downcast_ref::<CFNumber>() {
        // A lossy conversion (a float read as an integer) says so, so floats stay floats.
        return n
            .as_i64()
            .map(Value::Int)
            .or_else(|| n.as_f64().map(Value::Float));
    }
    if let Some(d) = v.downcast_ref::<CFData>() {
        return Some(Value::Data(d.to_vec()));
    }
    if let Some(d) = v.downcast_ref::<CFDictionary>() {
        return Some(Value::Dict(dict(d)));
    }
    if let Some(a) = v.downcast_ref::<CFArray>() {
        // SAFETY: a CFArray holds CoreFoundation objects.
        let a: &CFArray<CFType> = unsafe { a.cast_unchecked() };
        return Some(Value::Array(a.iter().filter_map(|e| value(&e)).collect()));
    }
    None
}

/// A dictionary with string keys as plain Rust; entries with other keys are left out.
pub fn dict(d: &CFDictionary) -> Dict {
    // SAFETY: the keys and values of a property dictionary are CoreFoundation objects.
    let d: &CFDictionary<CFType, CFType> = unsafe { d.cast_unchecked() };
    let (keys, values) = d.to_vecs();
    keys.iter()
        .zip(&values)
        .filter_map(|(k, v)| Some((k.downcast_ref::<CFString>()?.to_string(), value(v)?)))
        .collect()
}

pub fn string(s: &str) -> CFRetained<CFString> {
    CFString::from_str(s)
}
