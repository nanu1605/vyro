//! A Mac's network adapters (3.1.2), as plain values: what `networksetup`, `route` and `scutil`
//! (macOS's own commands, no administrator rights) answer, an interface's addresses, and
//! CoreWLAN's Wi-Fi numbers.

/// A hardware port: what System Settings calls the adapter, and its interface.
#[derive(Debug, Clone, PartialEq)]
pub struct Port {
    /// "Wi-Fi", "Ethernet", "Thunderbolt Bridge", "USB 10/100/1000 LAN".
    pub name: String,
    /// `en0`.
    pub device: String,
}

/// `networksetup -listallhardwareports`.
pub fn parse_ports(text: &str) -> Vec<Port> {
    let mut out = Vec::new();
    let mut name: Option<String> = None;
    for line in text.lines() {
        if let Some(n) = line.strip_prefix("Hardware Port:") {
            name = Some(n.trim().to_owned());
        } else if let Some(d) = line.strip_prefix("Device:") {
            let device = d.trim();
            if let Some(name) = name.take().filter(|_| !device.is_empty()) {
                out.push(Port {
                    name,
                    device: device.to_owned(),
                });
            }
        }
    }
    out
}

/// `route -n get default`: the router and the interface it is reached through; `None` without
/// a default route.
pub fn parse_default_route(text: &str) -> Option<(String, String)> {
    let field = |key: &str| {
        text.lines()
            .find_map(|l| l.trim().strip_prefix(key))
            .map(|v| v.trim().to_owned())
            .filter(|v| !v.is_empty())
    };
    Some((field("gateway:")?, field("interface:")?))
}

/// The DNS servers macOS asks: those for every query, and those kept for one interface.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Dns {
    pub global: Vec<String>,
    /// Interface name and its servers.
    pub scoped: Vec<(String, Vec<String>)>,
}

impl Dns {
    /// The servers an interface asks: its own, else those for every query if it is the primary.
    pub fn of(&self, device: &str, primary: bool) -> Vec<String> {
        self.scoped
            .iter()
            .find(|(d, _)| d == device)
            .map(|(_, s)| s.clone())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| {
                if primary {
                    self.global.clone()
                } else {
                    Vec::new()
                }
            })
    }
}

/// `scutil --dns`: the first resolver with servers in "DNS configuration", and each resolver
/// in "DNS configuration (for scoped queries)" by its interface.
pub fn parse_dns(text: &str) -> Dns {
    #[derive(Default)]
    struct Resolver {
        servers: Vec<String>,
        iface: Option<String>,
    }
    fn finish(r: Option<Resolver>, scoped: bool, dns: &mut Dns) {
        let Some(r) = r else { return };
        if r.servers.is_empty() {
            return;
        }
        if scoped {
            if let Some(i) = r.iface {
                if !dns.scoped.iter().any(|(d, _)| *d == i) {
                    dns.scoped.push((i, r.servers));
                }
            }
        } else if dns.global.is_empty() {
            dns.global = r.servers;
        }
    }
    let mut dns = Dns::default();
    let mut scoped_part = false;
    let mut current: Option<Resolver> = None;
    for line in text.lines() {
        let t = line.trim();
        if t.starts_with("DNS configuration") {
            finish(current.take(), scoped_part, &mut dns);
            scoped_part = t.contains("scoped");
        } else if t.starts_with("resolver #") {
            finish(current.take(), scoped_part, &mut dns);
            current = Some(Resolver::default());
        } else if let Some(r) = current.as_mut() {
            let Some((key, value)) = t.split_once(':') else {
                continue;
            };
            let (key, value) = (key.trim(), value.trim());
            if key.starts_with("nameserver[") {
                r.servers.push(value.to_owned());
            } else if key == "if_index" {
                // "6 (en0)".
                r.iface = value
                    .split_once('(')
                    .and_then(|(_, n)| n.strip_suffix(')'))
                    .map(str::to_owned);
            }
        }
    }
    finish(current.take(), scoped_part, &mut dns);
    dns
}

/// An interface's state and addresses (`getifaddrs`).
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Addrs {
    pub name: String,
    pub up: bool,
    /// Its link is up (a cable in, Wi-Fi joined).
    pub running: bool,
    pub mtu: Option<u32>,
    /// The link's speed in bits a second, where the driver gives one.
    pub baud: Option<u64>,
    pub mac: Option<String>,
    /// `192.168.1.24/24`.
    pub ipv4: Vec<String>,
    /// `fe80::1/64`.
    pub ipv6: Vec<String>,
}

/// A netmask's length: its leading one bits.
pub fn prefix(mask: &[u8]) -> u32 {
    let mut n = 0;
    for b in mask {
        if *b == 0xFF {
            n += 8;
        } else {
            n += b.leading_ones();
            break;
        }
    }
    n
}

/// A hardware address as macOS shows it: six bytes, lower-case hex, colons.
pub fn mac_text(bytes: &[u8]) -> Option<String> {
    (bytes.len() == 6 && bytes.iter().any(|&b| b != 0)).then(|| {
        bytes
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect::<Vec<_>>()
            .join(":")
    })
}

/// Wi-Fi as CoreWLAN reports it (its own numbering, kept as given).
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Wifi {
    /// `en0`.
    pub device: String,
    pub rssi: Option<i64>,
    pub noise: Option<i64>,
    /// Mbit/s.
    pub tx_rate: Option<f64>,
    pub channel: Option<u32>,
    /// `CWChannelBand`: 1 is 2.4 GHz, 2 is 5 GHz, 3 is 6 GHz.
    pub band: Option<u32>,
    /// `CWPHYMode`: 1 802.11a … 6 802.11ax, 7 802.11be.
    pub phy: Option<u32>,
    /// `CWSecurity`.
    pub security: Option<u32>,
}

impl Wifi {
    pub fn band_name(&self) -> Option<&'static str> {
        match self.band? {
            1 => Some("2.4 GHz"),
            2 => Some("5 GHz"),
            3 => Some("6 GHz"),
            _ => None,
        }
    }

    /// The channel's centre frequency in MHz.
    pub fn frequency_mhz(&self) -> Option<u32> {
        let c = self.channel.filter(|&c| c > 0)?;
        match self.band? {
            1 if c == 14 => Some(2484),
            1 => Some(2407 + 5 * c),
            2 => Some(5000 + 5 * c),
            3 => Some(5950 + 5 * c),
            _ => None,
        }
    }

    /// The standard in Windows' `DOT11_PHY_TYPE` numbering, which the shared words use.
    pub fn dot11_phy(&self) -> Option<u32> {
        Some(match self.phy? {
            1 => 4,
            2 => 5,
            3 => 6,
            4 => 7,
            5 => 8,
            6 => 10,
            7 => 11,
            _ => return None,
        })
    }

    pub fn security_name(&self) -> Option<&'static str> {
        Some(match self.security? {
            0 => "Open",
            1 | 6 => "WEP",
            2 | 3 => "WPA-Personal",
            4 | 5 => "WPA2-Personal",
            7 | 8 => "WPA-Enterprise",
            9 | 10 => "WPA2-Enterprise",
            11 | 13 => "WPA3-Personal",
            12 => "WPA3-Enterprise",
            14 | 15 => "Enhanced Open (OWE)",
            _ => return None,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // Constructed answers in the commands' own layout.
    const PORTS: &str = "
Hardware Port: Ethernet
Device: en0
Ethernet Address: 3c:a6:f6:00:00:01

Hardware Port: Wi-Fi
Device: en1
Ethernet Address: 3c:a6:f6:00:00:02

Hardware Port: Thunderbolt Bridge
Device: bridge0
Ethernet Address: 36:00:00:00:00:00

VLAN Configurations
===================
";

    const ROUTE: &str = "   route to: default
destination: default
       mask: default
    gateway: 192.168.1.1
  interface: en1
      flags: <UP,GATEWAY,DONE,STATIC,PRCLONING,GLOBAL>
 recvpipe  sendpipe  ssthresh  rtt,msec    rttvar  hopcount      mtu     expire
       0         0         0         0         0         0      1500         0
";

    const DNS: &str = "
DNS configuration

resolver #1
  search domain[0] : lan
  nameserver[0] : 192.168.1.1
  nameserver[1] : fd00::1
  if_index : 7 (en1)
  flags    : Request A records, Request AAAA records
  reach    : 0x00020002 (Reachable,Directly Reachable Address)

resolver #2
  domain   : local
  options  : mdns
  timeout  : 5
  flags    : Request A records, Request AAAA records
  reach    : 0x00000000 (Not Reachable)
  order    : 300000

DNS configuration (for scoped queries)

resolver #1
  search domain[0] : lan
  nameserver[0] : 192.168.1.1
  if_index : 7 (en1)
  flags    : Scoped, Request A records
  reach    : 0x00020002 (Reachable,Directly Reachable Address)

resolver #2
  nameserver[0] : 10.0.0.1
  if_index : 4 (en0)
  flags    : Scoped, Request A records
  reach    : 0x00020002 (Reachable,Directly Reachable Address)
";

    #[test]
    fn hardware_ports() {
        let p = parse_ports(PORTS);
        let names: Vec<_> = p
            .iter()
            .map(|p| (p.name.as_str(), p.device.as_str()))
            .collect();
        assert_eq!(
            names,
            vec![
                ("Ethernet", "en0"),
                ("Wi-Fi", "en1"),
                ("Thunderbolt Bridge", "bridge0")
            ]
        );
        assert!(parse_ports("").is_empty());
    }

    #[test]
    fn default_route() {
        assert_eq!(
            parse_default_route(ROUTE),
            Some(("192.168.1.1".into(), "en1".into()))
        );
        assert_eq!(
            parse_default_route("route: writing to routing socket: not in table"),
            None
        );
    }

    #[test]
    fn dns_servers() {
        let d = parse_dns(DNS);
        assert_eq!(d.global, vec!["192.168.1.1", "fd00::1"]);
        assert_eq!(d.of("en1", true), vec!["192.168.1.1"]);
        assert_eq!(d.of("en0", false), vec!["10.0.0.1"]);
        // Neither scoped nor primary: none.
        assert!(d.of("en5", false).is_empty());
        assert_eq!(d.of("en5", true), d.global);
        assert_eq!(parse_dns(""), Dns::default());
    }

    #[test]
    fn masks_and_addresses() {
        assert_eq!(prefix(&[255, 255, 255, 0]), 24);
        assert_eq!(prefix(&[255, 255, 240, 0]), 20);
        assert_eq!(prefix(&[0xFF; 8]), 64);
        assert_eq!(prefix(&[0, 0, 0, 0]), 0);
        assert_eq!(
            mac_text(&[0x3c, 0xa6, 0xf6, 0, 0, 1]).as_deref(),
            Some("3c:a6:f6:00:00:01")
        );
        assert_eq!(mac_text(&[0; 6]), None);
        assert_eq!(mac_text(&[1, 2, 3]), None);
    }

    #[test]
    fn wifi_numbers() {
        let w = Wifi {
            channel: Some(36),
            band: Some(2),
            phy: Some(6),
            security: Some(4),
            ..Default::default()
        };
        assert_eq!(w.band_name(), Some("5 GHz"));
        assert_eq!(w.frequency_mhz(), Some(5180));
        assert_eq!(w.dot11_phy(), Some(10));
        assert_eq!(w.security_name(), Some("WPA2-Personal"));
        let w = Wifi {
            channel: Some(6),
            band: Some(1),
            phy: Some(4),
            ..Default::default()
        };
        assert_eq!(w.frequency_mhz(), Some(2437));
        assert_eq!(w.dot11_phy(), Some(7));
        assert_eq!(
            Wifi {
                channel: Some(37),
                band: Some(3),
                ..Default::default()
            }
            .frequency_mhz(),
            Some(6135)
        );
        assert_eq!(Wifi::default().frequency_mhz(), None);
    }
}
