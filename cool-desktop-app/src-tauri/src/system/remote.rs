use serde::Serialize;

/// Metrics collected from a connected remote server over SSH.
#[derive(Debug, Serialize, Clone, Default)]
pub struct RemoteMetrics {
    pub cpu_usage: f32,
    pub memory_used: u64,
    pub memory_total: u64,
    pub memory_percent: f32,
    pub disk_used: u64,
    pub disk_total: u64,
    pub disk_percent: f32,
    pub network_rx: u64, // bytes/sec
    pub network_tx: u64, // bytes/sec
    pub uptime: u64,
    pub load1: f32,
    pub load5: f32,
    pub load15: f32,
    pub process_count: usize,
    pub top_processes: Vec<RemoteProcess>,
}

#[derive(Debug, Serialize, Clone)]
pub struct RemoteProcess {
    pub pid: u32,
    pub name: String,
    pub cpu_usage: f32,
    pub memory: u64, // bytes
}

/// A single POSIX shell script that samples everything we need in one SSH
/// round-trip. CPU and network are rates, so /proc/stat and /proc/net/dev are
/// read twice with a 0.5s gap; the output is delimited into labeled sections
/// that `parse_remote_metrics` splits apart.
pub const REMOTE_METRICS_SCRIPT: &str = r#"
echo "===STAT1==="; cat /proc/stat | grep '^cpu '
echo "===NET1==="; cat /proc/net/dev
sleep 0.5
echo "===STAT2==="; cat /proc/stat | grep '^cpu '
echo "===NET2==="; cat /proc/net/dev
echo "===MEM==="; cat /proc/meminfo
echo "===UPTIME==="; cat /proc/uptime
echo "===LOAD==="; cat /proc/loadavg
echo "===DISK==="; df -kP -x tmpfs -x devtmpfs -x overlay 2>/dev/null | tail -n +2
echo "===PROCCOUNT==="; ls -1 /proc | grep -E '^[0-9]+$' | wc -l
echo "===PROCS==="; ps -eo pid,comm,pcpu,rss --sort=-pcpu 2>/dev/null | head -n 11
echo "===END==="
"#;

/// Parse the raw stdout of `REMOTE_METRICS_SCRIPT` into `RemoteMetrics`.
pub fn parse_remote_metrics(raw: &str) -> RemoteMetrics {
    let sections = split_sections(raw);
    let mut m = RemoteMetrics::default();

    // CPU: delta of busy vs total jiffies between the two /proc/stat samples.
    if let (Some(s1), Some(s2)) = (sections.get("STAT1"), sections.get("STAT2")) {
        m.cpu_usage = cpu_delta(s1, s2);
    }

    // Network: delta bytes / 0.5s across all non-loopback interfaces.
    if let (Some(n1), Some(n2)) = (sections.get("NET1"), sections.get("NET2")) {
        let (rx1, tx1) = net_totals(n1);
        let (rx2, tx2) = net_totals(n2);
        m.network_rx = (rx2.saturating_sub(rx1)) * 2; // *2 because interval is 0.5s
        m.network_tx = (tx2.saturating_sub(tx1)) * 2;
    }

    if let Some(mem) = sections.get("MEM") {
        let (total, available) = parse_meminfo(mem);
        m.memory_total = total;
        m.memory_used = total.saturating_sub(available);
        m.memory_percent = if total > 0 {
            (m.memory_used as f32 / total as f32) * 100.0
        } else {
            0.0
        };
    }

    if let Some(up) = sections.get("UPTIME") {
        m.uptime = up
            .split_whitespace()
            .next()
            .and_then(|s| s.parse::<f64>().ok())
            .map(|f| f as u64)
            .unwrap_or(0);
    }

    if let Some(load) = sections.get("LOAD") {
        let parts: Vec<f32> = load
            .split_whitespace()
            .take(3)
            .filter_map(|s| s.parse().ok())
            .collect();
        m.load1 = parts.first().copied().unwrap_or(0.0);
        m.load5 = parts.get(1).copied().unwrap_or(0.0);
        m.load15 = parts.get(2).copied().unwrap_or(0.0);
    }

    if let Some(disk) = sections.get("DISK") {
        let (used, total) = parse_disk(disk);
        m.disk_used = used;
        m.disk_total = total;
        m.disk_percent = if total > 0 {
            (used as f32 / total as f32) * 100.0
        } else {
            0.0
        };
    }

    if let Some(pc) = sections.get("PROCCOUNT") {
        m.process_count = pc.trim().parse().unwrap_or(0);
    }

    if let Some(procs) = sections.get("PROCS") {
        m.top_processes = parse_procs(procs);
    }

    m
}

fn split_sections(raw: &str) -> std::collections::HashMap<String, String> {
    let mut map = std::collections::HashMap::new();
    let mut current: Option<String> = None;
    let mut buf = String::new();
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("===") && trimmed.ends_with("===") {
            if let Some(key) = current.take() {
                map.insert(key, std::mem::take(&mut buf));
            }
            let name = trimmed.trim_matches('=').to_string();
            if name != "END" {
                current = Some(name);
            }
        } else if current.is_some() {
            buf.push_str(line);
            buf.push('\n');
        }
    }
    if let Some(key) = current.take() {
        map.insert(key, buf);
    }
    map
}

/// CPU usage percent from two `cpu ...` lines of /proc/stat.
fn cpu_delta(line1: &str, line2: &str) -> f32 {
    let parse = |line: &str| -> (u64, u64) {
        let vals: Vec<u64> = line
            .split_whitespace()
            .skip(1) // skip "cpu"
            .filter_map(|s| s.parse().ok())
            .collect();
        let total: u64 = vals.iter().sum();
        // idle = idle (index 3) + iowait (index 4)
        let idle = vals.get(3).copied().unwrap_or(0) + vals.get(4).copied().unwrap_or(0);
        (total, idle)
    };
    let (t1, i1) = parse(line1);
    let (t2, i2) = parse(line2);
    let total_delta = t2.saturating_sub(t1) as f32;
    let idle_delta = i2.saturating_sub(i1) as f32;
    if total_delta <= 0.0 {
        return 0.0;
    }
    (((total_delta - idle_delta) / total_delta) * 100.0).clamp(0.0, 100.0)
}

/// Sum rx/tx bytes across interfaces from /proc/net/dev, skipping loopback.
fn net_totals(dev: &str) -> (u64, u64) {
    let mut rx = 0u64;
    let mut tx = 0u64;
    for line in dev.lines() {
        let Some((iface, rest)) = line.split_once(':') else {
            continue;
        };
        let iface = iface.trim();
        if iface == "lo" || iface.is_empty() {
            continue;
        }
        let cols: Vec<u64> = rest.split_whitespace().filter_map(|s| s.parse().ok()).collect();
        // /proc/net/dev columns: rx bytes = 0, tx bytes = 8
        if let Some(v) = cols.first() {
            rx += v;
        }
        if let Some(v) = cols.get(8) {
            tx += v;
        }
    }
    (rx, tx)
}

/// Returns (total_bytes, available_bytes) from /proc/meminfo (values are in kB).
fn parse_meminfo(mem: &str) -> (u64, u64) {
    let mut total = 0u64;
    let mut available = 0u64;
    for line in mem.lines() {
        let mut it = line.split_whitespace();
        match it.next() {
            Some("MemTotal:") => total = it.next().and_then(|s| s.parse().ok()).unwrap_or(0),
            Some("MemAvailable:") => available = it.next().and_then(|s| s.parse().ok()).unwrap_or(0),
            _ => {}
        }
    }
    (total * 1024, available * 1024)
}

/// Sum used/total across `df -kP` rows (values in 1K blocks).
fn parse_disk(disk: &str) -> (u64, u64) {
    let mut used = 0u64;
    let mut total = 0u64;
    for line in disk.lines() {
        let cols: Vec<&str> = line.split_whitespace().collect();
        // Filesystem, 1K-blocks, Used, Available, Use%, Mounted
        if cols.len() >= 3 {
            let t: u64 = cols[1].parse().unwrap_or(0);
            let u: u64 = cols[2].parse().unwrap_or(0);
            total += t * 1024;
            used += u * 1024;
        }
    }
    (used, total)
}

/// Parse `ps -eo pid,comm,pcpu,rss` rows (skips the header line).
fn parse_procs(procs: &str) -> Vec<RemoteProcess> {
    procs
        .lines()
        .filter(|l| {
            // skip the header row that starts with "PID"
            !l.trim_start().to_uppercase().starts_with("PID") && !l.trim().is_empty()
        })
        .filter_map(|line| {
            let cols: Vec<&str> = line.split_whitespace().collect();
            if cols.len() < 4 {
                return None;
            }
            Some(RemoteProcess {
                pid: cols[0].parse().unwrap_or(0),
                name: cols[1].to_string(),
                cpu_usage: cols[2].parse().unwrap_or(0.0),
                memory: cols[3].parse::<u64>().unwrap_or(0) * 1024, // rss is in kB
            })
        })
        .collect()
}
