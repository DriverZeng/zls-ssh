use serde::Serialize;
use sysinfo::{System, Networks, Disks};
use std::sync::{Mutex, OnceLock};
use std::time::Instant;

/// Persistent network sampler. Network throughput is a rate, so it needs two
/// samples over a known interval — a single freshly-refreshed `Networks`
/// reports meaningless byte counters. We keep the `Networks` handle alive
/// across calls and divide the per-refresh delta by the elapsed time.
static NET_STATE: OnceLock<Mutex<(Networks, Instant)>> = OnceLock::new();

/// Returns local network throughput in bytes/sec as (rx, tx). The first call
/// after startup returns 0 because there is no prior sample to diff against.
fn sample_network_rate() -> (u64, u64) {
    let state = NET_STATE.get_or_init(|| {
        Mutex::new((Networks::new_with_refreshed_list(), Instant::now()))
    });
    let mut guard = match state.lock() {
        Ok(g) => g,
        Err(poisoned) => poisoned.into_inner(),
    };
    let elapsed = guard.1.elapsed().as_secs_f64();
    guard.0.refresh();
    let mut rx = 0u64;
    let mut tx = 0u64;
    for (_iface, network) in guard.0.iter() {
        rx += network.received();
        tx += network.transmitted();
    }
    guard.1 = Instant::now();
    if elapsed <= 0.0 {
        return (0, 0);
    }
    (
        (rx as f64 / elapsed) as u64,
        (tx as f64 / elapsed) as u64,
    )
}

#[derive(Debug, Serialize, Clone)]
pub struct SystemMetrics {
    pub cpu_usage: f32,
    pub memory_used: u64,
    pub memory_total: u64,
    pub memory_percent: f32,
    pub disk_used: u64,
    pub disk_total: u64,
    pub disk_percent: f32,
    pub network_rx: u64,
    pub network_tx: u64,
    pub uptime: u64,
    pub process_count: usize,
}

#[derive(Debug, Serialize, Clone)]
pub struct ProcessInfo {
    pub pid: u32,
    pub name: String,
    pub cpu_usage: f32,
    pub memory: u64,
}

pub fn get_system_metrics() -> SystemMetrics {
    let mut sys = System::new_all();
    sys.refresh_all();

    let cpu_usage = sys.global_cpu_info().cpu_usage();
    let memory_total = sys.total_memory();
    let memory_used = sys.used_memory();
    let memory_percent = (memory_used as f32 / memory_total as f32) * 100.0;

    let disks = Disks::new_with_refreshed_list();
    let mut disk_total = 0;
    let mut disk_used = 0;
    for disk in &disks {
        disk_total += disk.total_space();
        disk_used += disk.total_space() - disk.available_space();
    }
    let disk_percent = if disk_total > 0 {
        (disk_used as f32 / disk_total as f32) * 100.0
    } else {
        0.0
    };

    let (network_rx, network_tx) = sample_network_rate();

    SystemMetrics {
        cpu_usage,
        memory_used,
        memory_total,
        memory_percent,
        disk_used,
        disk_total,
        disk_percent,
        network_rx,
        network_tx,
        uptime: System::uptime(),
        process_count: sys.processes().len(),
    }
}

pub fn get_top_processes(limit: usize) -> Vec<ProcessInfo> {
    let mut sys = System::new_all();
    sys.refresh_all();

    let mut processes: Vec<ProcessInfo> = sys
        .processes()
        .iter()
        .map(|(pid, process)| ProcessInfo {
            pid: pid.as_u32(),
            name: process.name().to_string(),
            cpu_usage: process.cpu_usage(),
            memory: process.memory(),
        })
        .collect();

    processes.sort_by(|a, b| b.cpu_usage.partial_cmp(&a.cpu_usage).unwrap());
    processes.truncate(limit);
    processes
}
