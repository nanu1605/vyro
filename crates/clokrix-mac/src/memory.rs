//! Memory as Activity Monitor counts it (3.1), from the kernel's page counts
//! (`host_statistics64`, `HOST_VM_INFO64`): App Memory (pages that belong to programs, less those
//! they would give back), Wired, Compressed (pages the compressor holds), Cached Files and Free.
//! Memory Used is App Memory, Wired and Compressed together.

/// The page counts read, each in pages.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Pages {
    pub free: u64,
    pub active: u64,
    pub inactive: u64,
    pub speculative: u64,
    pub wired: u64,
    pub purgeable: u64,
    /// Pages backed by files (cached files).
    pub external: u64,
    /// Pages backed by nothing (programs' own).
    pub internal: u64,
    /// Pages the compressor's store takes up.
    pub compressor: u64,
}

/// Memory in bytes.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Summary {
    pub total: u64,
    pub used: u64,
    pub app: u64,
    pub wired: u64,
    pub compressed: u64,
    pub cached: u64,
    /// What programs could have without anything swapped: total less used.
    pub available: u64,
    pub free: u64,
}

pub fn summary(p: &Pages, page_size: u64, total: u64) -> Summary {
    let b = |pages: u64| pages.saturating_mul(page_size);
    let app = b(p.internal.saturating_sub(p.purgeable));
    let wired = b(p.wired);
    let compressed = b(p.compressor);
    let used = (app + wired + compressed).min(total);
    Summary {
        total,
        used,
        app,
        wired,
        compressed,
        cached: b(p.external + p.purgeable),
        available: total - used,
        free: b(p.free + p.speculative),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_like_activity_monitor() {
        // An 8 GB Mac with 16 KB pages.
        let p = Pages {
            free: 20_000,
            speculative: 1_000,
            active: 150_000,
            inactive: 140_000,
            wired: 90_000,
            purgeable: 5_000,
            external: 120_000,
            internal: 200_000,
            compressor: 40_000,
        };
        let s = summary(&p, 16_384, 8 << 30);
        assert_eq!(s.app, 195_000 * 16_384);
        assert_eq!(s.wired, 90_000 * 16_384);
        assert_eq!(s.compressed, 40_000 * 16_384);
        assert_eq!(s.used, s.app + s.wired + s.compressed);
        assert_eq!(s.available, (8 << 30) - s.used);
        assert_eq!(s.cached, 125_000 * 16_384);
        assert_eq!(s.free, 21_000 * 16_384);
    }

    #[test]
    fn never_more_used_than_there_is() {
        let p = Pages {
            internal: 10,
            wired: 10,
            compressor: 10,
            ..Default::default()
        };
        let s = summary(&p, 1 << 20, 16 << 20);
        assert_eq!((s.used, s.available), (16 << 20, 0));
    }
}
