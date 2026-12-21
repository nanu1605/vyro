//! A property as IOKit and IOReport give it (a CoreFoundation value), as plain Rust: what the
//! decoders read, so that they build and are tested anywhere.

use std::collections::BTreeMap;

/// A dictionary of properties.
pub type Dict = BTreeMap<String, Value>;

#[derive(Debug, Clone, PartialEq)]
pub enum Value {
    Bool(bool),
    Int(i64),
    Float(f64),
    Str(String),
    Data(Vec<u8>),
    Array(Vec<Value>),
    Dict(Dict),
}

impl Value {
    /// An integer, or a float with no fraction; a boolean as 0 or 1.
    pub fn as_i64(&self) -> Option<i64> {
        match self {
            Value::Int(i) => Some(*i),
            Value::Float(f) if f.fract() == 0.0 && f.is_finite() => Some(*f as i64),
            Value::Bool(b) => Some(i64::from(*b)),
            _ => None,
        }
    }

    pub fn as_f64(&self) -> Option<f64> {
        match self {
            Value::Int(i) => Some(*i as f64),
            Value::Float(f) if f.is_finite() => Some(*f),
            _ => None,
        }
    }

    pub fn as_bool(&self) -> Option<bool> {
        match self {
            Value::Bool(b) => Some(*b),
            Value::Int(i) => Some(*i != 0),
            _ => None,
        }
    }

    /// A string; data that is text ending in NULs (as IORegistry keeps some names) as that text.
    pub fn as_str(&self) -> Option<&str> {
        match self {
            Value::Str(s) => Some(s),
            Value::Data(d) => {
                let end = d.iter().position(|&b| b == 0).unwrap_or(d.len());
                std::str::from_utf8(&d[..end])
                    .ok()
                    .filter(|s| !s.is_empty())
            }
            _ => None,
        }
    }

    pub fn as_data(&self) -> Option<&[u8]> {
        match self {
            Value::Data(d) => Some(d),
            _ => None,
        }
    }

    pub fn as_dict(&self) -> Option<&Dict> {
        match self {
            Value::Dict(d) => Some(d),
            _ => None,
        }
    }

    pub fn as_array(&self) -> Option<&[Value]> {
        match self {
            Value::Array(a) => Some(a),
            _ => None,
        }
    }
}

/// Reads properties by name.
pub trait DictExt {
    fn int(&self, key: &str) -> Option<i64>;
    fn float(&self, key: &str) -> Option<f64>;
    fn flag(&self, key: &str) -> Option<bool>;
    fn text(&self, key: &str) -> Option<&str>;
    fn dict(&self, key: &str) -> Option<&Dict>;
}

impl DictExt for Dict {
    fn int(&self, key: &str) -> Option<i64> {
        self.get(key).and_then(Value::as_i64)
    }
    fn float(&self, key: &str) -> Option<f64> {
        self.get(key).and_then(Value::as_f64)
    }
    fn flag(&self, key: &str) -> Option<bool> {
        self.get(key).and_then(Value::as_bool)
    }
    fn text(&self, key: &str) -> Option<&str> {
        self.get(key).and_then(Value::as_str)
    }
    fn dict(&self, key: &str) -> Option<&Dict> {
        self.get(key).and_then(Value::as_dict)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_each_kind() {
        assert_eq!(Value::Float(3.0).as_i64(), Some(3));
        assert_eq!(Value::Float(3.5).as_i64(), None);
        assert_eq!(Value::Int(7).as_f64(), Some(7.0));
        assert_eq!(
            Value::Data(b"Apple M2\0\0".to_vec()).as_str(),
            Some("Apple M2")
        );
        assert_eq!(Value::Data(vec![0, 0]).as_str(), None);
        let mut d = Dict::new();
        d.insert("CycleCount".into(), Value::Int(212));
        d.insert("IsCharging".into(), Value::Bool(true));
        assert_eq!(d.int("CycleCount"), Some(212));
        assert_eq!(d.flag("IsCharging"), Some(true));
        assert_eq!(d.int("Missing"), None);
    }
}
