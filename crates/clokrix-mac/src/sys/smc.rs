//! The SMC's user client (`AppleSMC`): keys read by name, never written.

use std::collections::HashMap;
use std::ffi::c_void;
use std::mem::size_of;

use objc2_io_kit::{io_connect_t, IOConnectCallStructMethod, IOServiceClose, IOServiceOpen};

use super::host::task_self;
use super::iokit;
use crate::smc::{decode, fourcc, name_of};

#[repr(C)]
#[derive(Clone, Copy, Default)]
struct Vers {
    major: u8,
    minor: u8,
    build: u8,
    reserved: u8,
    release: u16,
}

#[repr(C)]
#[derive(Clone, Copy, Default)]
struct PLimit {
    version: u16,
    length: u16,
    cpu: u32,
    gpu: u32,
    mem: u32,
}

#[repr(C)]
#[derive(Clone, Copy, Default)]
struct KeyInfo {
    size: u32,
    kind: u32,
    attributes: u8,
}

/// The structure the SMC's user client takes and gives back (80 bytes).
#[repr(C)]
#[derive(Clone, Copy, Default)]
struct KeyData {
    key: u32,
    vers: Vers,
    p_limit: PLimit,
    info: KeyInfo,
    result: u8,
    status: u8,
    command: u8,
    data32: u32,
    bytes: [u8; 32],
}

const _: () = assert!(size_of::<KeyData>() == 80);

/// The user client's one method.
const HANDLE_EVENT: u32 = 2;
const READ_BYTES: u8 = 5;
const READ_INDEX: u8 = 8;
const READ_INFO: u8 = 9;

/// An open connection to the SMC, closed when dropped.
pub struct Smc {
    conn: io_connect_t,
    info: HashMap<u32, KeyInfo>,
}

impl Drop for Smc {
    fn drop(&mut self) {
        IOServiceClose(self.conn);
    }
}

impl Smc {
    pub fn open() -> Option<Self> {
        let service = iokit::services("AppleSMC").into_iter().next()?;
        let mut conn: io_connect_t = 0;
        // SAFETY: opens a connection to the service for this task.
        let kr = unsafe { IOServiceOpen(service.raw(), task_self(), 0, &mut conn) };
        (kr == 0 && conn != 0).then(|| Smc {
            conn,
            info: HashMap::new(),
        })
    }

    fn call(&self, input: &KeyData) -> Option<KeyData> {
        let mut out = KeyData::default();
        let mut size = size_of::<KeyData>();
        // SAFETY: both structures are the 80 bytes the method takes and fills.
        let kr = unsafe {
            IOConnectCallStructMethod(
                self.conn,
                HANDLE_EVENT,
                (input as *const KeyData).cast::<c_void>(),
                size_of::<KeyData>(),
                (&mut out as *mut KeyData).cast::<c_void>(),
                &mut size,
            )
        };
        (kr == 0 && out.result == 0).then_some(out)
    }

    fn key_info(&mut self, key: u32) -> Option<KeyInfo> {
        if let Some(i) = self.info.get(&key) {
            return Some(*i);
        }
        let out = self.call(&KeyData {
            key,
            command: READ_INFO,
            ..Default::default()
        })?;
        self.info.insert(key, out.info);
        Some(out.info)
    }

    /// A key's type (e.g. `flt `) and bytes.
    pub fn read_raw(&mut self, name: &str) -> Option<(String, Vec<u8>)> {
        let key = fourcc(name)?;
        let info = self.key_info(key)?;
        let size = (info.size as usize).min(32);
        let out = self.call(&KeyData {
            key,
            info: KeyInfo {
                size: info.size,
                ..Default::default()
            },
            command: READ_BYTES,
            ..Default::default()
        })?;
        Some((name_of(info.kind), out.bytes[..size].to_vec()))
    }

    /// A key's value as a number.
    pub fn read(&mut self, name: &str) -> Option<f64> {
        let (kind, bytes) = self.read_raw(name)?;
        decode(&kind, &bytes)
    }

    /// Every key the SMC has, by name.
    pub fn keys(&mut self) -> Vec<String> {
        let count = self.read("#KEY").unwrap_or(0.0) as u32;
        (0..count.min(4096))
            .filter_map(|i| {
                let out = self.call(&KeyData {
                    command: READ_INDEX,
                    data32: i,
                    ..Default::default()
                })?;
                Some(name_of(out.key))
            })
            .collect()
    }
}
