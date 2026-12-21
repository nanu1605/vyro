//! What the system lists, as plain values: processes, network interfaces and volumes.

/// A process as read now.
#[derive(Debug, Clone, PartialEq)]
pub struct Proc {
    pub pid: i32,
    pub name: String,
    /// CPU time since it started, in nanoseconds; `None` where macOS keeps it from us.
    pub cpu_ns: Option<u64>,
    /// Memory it has resident, in bytes.
    pub resident: Option<u64>,
}

/// An interface's counters, as read now.
#[derive(Debug, Clone, PartialEq)]
pub struct Iface {
    pub name: String,
    pub up: bool,
    /// Bytes received and sent since it came up. 32-bit counters: they wrap at 4 GiB.
    pub rx: u32,
    pub tx: u32,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Volume {
    pub mount: String,
    pub fs: String,
    pub total: u64,
    /// What programs can still write (APFS volumes share their container's free space).
    pub free: u64,
    pub read_only: bool,
}
