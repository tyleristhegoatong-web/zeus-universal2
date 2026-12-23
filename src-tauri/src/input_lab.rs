use crate::error::ApexResult;
use crate::models::{InputStatsSummary, RawInputSample};
use parking_lot::Mutex;
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::Arc;

#[cfg(windows)]
use windows::Win32::System::Performance::{QueryPerformanceCounter, QueryPerformanceFrequency};

const MAX_SAMPLES: usize = 8_000;
const CHATTER_THRESHOLD_US: f64 = 40_000.0;

#[derive(Default)]
pub struct InputLabState {
    pub recording: bool,
    pub samples: Vec<RawInputSample>,
    pub last_qpc_by_device: HashMap<String, u64>,
    pub last_click_us_by_button: HashMap<String, f64>,
    pub chatter_count: usize,
    pub active_keys: HashSet<String>,
    pub rollover_peak: usize,
    pub qpc_frequency_hz: u64,
}

impl InputLabState {
    pub fn new() -> Self {
        Self {
            recording: false,
            samples: Vec::with_capacity(2_048),
            last_qpc_by_device: HashMap::new(),
            last_click_us_by_button: HashMap::new(),
            chatter_count: 0,
            active_keys: HashSet::new(),
            rollover_peak: 0,
            qpc_frequency_hz: query_qpc_frequency(),
        }
    }

    pub fn reset(&mut self) {
        self.samples.clear();
        self.last_qpc_by_device.clear();
        self.last_click_us_by_button.clear();
        self.chatter_count = 0;
        self.active_keys.clear();
        self.rollover_peak = 0;
        self.qpc_frequency_hz = query_qpc_frequency();
    }

    pub fn push_sample(
        &mut self,
        device_kind: &str,
        event_code: &str,
        dx: i32,
        dy: i32,
        wheel_delta: i32,
        timestamp_qpc: u64,
    ) {
        let freq = self.qpc_frequency_hz.max(1) as f64;
        let delta_us = if let Some(&prev) = self.last_qpc_by_device.get(device_kind) {
            if timestamp_qpc > prev {
                ((timestamp_qpc - prev) as f64 * 1_000_000.0) / freq
            } else {
                0.0
            }
        } else {
            0.0
        };
        self.last_qpc_by_device
            .insert(device_kind.to_string(), timestamp_qpc);

        if device_kind == "mouse_button" && event_code.ends_with("_down") {
            let now_us = (timestamp_qpc as f64 * 1_000_000.0) / freq;
            if let Some(&last_us) = self.last_click_us_by_button.get(event_code) {
                let click_delta = now_us - last_us;
                if click_delta > 0.0 && click_delta < CHATTER_THRESHOLD_US {
                    self.chatter_count += 1;
                }
            }
            self.last_click_us_by_button
                .insert(event_code.to_string(), now_us);
        }

        if device_kind == "keyboard" {
            if event_code.ends_with("_down") {
                self.active_keys.insert(event_code.replace("_down", ""));
                if self.active_keys.len() > self.rollover_peak {
                    self.rollover_peak = self.active_keys.len();
                }
            } else if event_code.ends_with("_up") {
                self.active_keys.remove(&event_code.replace("_up", ""));
            }
        }

        if self.samples.len() >= MAX_SAMPLES {
            self.samples.remove(0);
        }

        self.samples.push(RawInputSample {
            timestamp_qpc,
            delta_us,
            device_kind: device_kind.to_string(),
            event_code: event_code.to_string(),
            dx,
            dy,
            wheel_delta,
        });
    }
}

pub type SharedInputLab = Arc<Mutex<InputLabState>>;

pub fn query_qpc_frequency() -> u64 {
    #[cfg(windows)]
    unsafe {
        let mut freq = 0i64;
        if QueryPerformanceFrequency(&mut freq).is_ok() && freq > 0 {
            return freq as u64;
        }
    }
    10_000_000
}

pub fn query_qpc_now() -> u64 {
    #[cfg(windows)]
    unsafe {
        let mut counter = 0i64;
        if QueryPerformanceCounter(&mut counter).is_ok() && counter > 0 {
            return counter as u64;
        }
    }
    0
}

pub fn compute_input_stats(samples: &[RawInputSample], chatter_count: usize, rollover_peak: usize, qpc_hz: u64) -> InputStatsSummary {
    let valid_deltas: Vec<f64> = samples
        .iter()
        .map(|s| s.delta_us)
        .filter(|&d| d > 50.0 && d < 100_000.0)
        .collect();

    if valid_deltas.is_empty() {
        return InputStatsSummary {
            total_events: samples.len(),
            polling_hz_avg: 0.0,
            polling_hz_peak: 0.0,
            interval_min_us: 0.0,
            interval_max_us: 0.0,
            interval_avg_us: 0.0,
            jitter_std_dev_us: 0.0,
            chatter_events_under_40ms: chatter_count,
            rollover_peak,
            missed_reports_estimate: 0,
            qpc_frequency_hz: qpc_hz,
        };
    }

    let min_us = valid_deltas.iter().copied().fold(f64::INFINITY, f64::min);
    let max_us = valid_deltas.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    let avg_us = valid_deltas.iter().sum::<f64>() / valid_deltas.len() as f64;
    let variance = valid_deltas
        .iter()
        .map(|d| (d - avg_us).powi(2))
        .sum::<f64>()
        / valid_deltas.len() as f64;
    let std_dev_us = variance.sqrt();

    let polling_avg = if avg_us > 0.0 { 1_000_000.0 / avg_us } else { 0.0 };
    let polling_peak = if min_us > 0.0 { 1_000_000.0 / min_us } else { 0.0 };
    let missed = valid_deltas.iter().filter(|&&d| d > avg_us * 1.85).count();

    InputStatsSummary {
        total_events: samples.len(),
        polling_hz_avg: (polling_avg * 10.0).round() / 10.0,
        polling_hz_peak: (polling_peak * 10.0).round() / 10.0,
        interval_min_us: (min_us * 100.0).round() / 100.0,
        interval_max_us: (max_us * 100.0).round() / 100.0,
        interval_avg_us: (avg_us * 100.0).round() / 100.0,
        jitter_std_dev_us: (std_dev_us * 100.0).round() / 100.0,
        chatter_events_under_40ms: chatter_count,
        rollover_peak,
        missed_reports_estimate: missed,
        qpc_frequency_hz: qpc_hz,
    }
}

pub fn export_samples_csv(samples: &[RawInputSample], destination: &Path) -> ApexResult<usize> {
    let mut writer = csv::Writer::from_path(destination)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e.to_string()))?;
    for sample in samples {
        writer
            .serialize(sample)
            .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e.to_string()))?;
    }
    writer.flush()?;
    Ok(samples.len())
}

pub fn export_samples_json(samples: &[RawInputSample], destination: &Path) -> ApexResult<usize> {
    let payload = serde_json::to_string_pretty(samples)?;
    std::fs::write(destination, payload)?;
    Ok(samples.len())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_exact_1000hz_polling_and_zero_jitter() {
        let samples = vec![
            RawInputSample {
                timestamp_qpc: 10_000,
                delta_us: 1000.0,
                device_kind: "mouse".into(),
                event_code: "move".into(),
                dx: 2,
                dy: 0,
                wheel_delta: 0,
            },
            RawInputSample {
                timestamp_qpc: 20_000,
                delta_us: 1000.0,
                device_kind: "mouse".into(),
                event_code: "move".into(),
                dx: 2,
                dy: 1,
                wheel_delta: 0,
            },
            RawInputSample {
                timestamp_qpc: 30_000,
                delta_us: 1000.0,
                device_kind: "mouse".into(),
                event_code: "move".into(),
                dx: 3,
                dy: 0,
                wheel_delta: 0,
            },
        ];
        let stats = compute_input_stats(&samples, 0, 0, 10_000_000);
        assert_eq!(stats.polling_hz_avg, 1000.0);
        assert_eq!(stats.jitter_std_dev_us, 0.0);
        assert_eq!(stats.missed_reports_estimate, 0);
    }

    #[test]
    fn detects_chatter_under_40ms_and_tracks_rollover() {
        let mut lab = InputLabState::new();
        lab.qpc_frequency_hz = 1_000_000;
        lab.push_sample("mouse_button", "lmb_down", 0, 0, 0, 100_000);
        lab.push_sample("mouse_button", "lmb_down", 0, 0, 0, 125_000); // 25 ms -> chatter!
        assert_eq!(lab.chatter_count, 1);

        lab.push_sample("keyboard", "w_down", 0, 0, 0, 200_000);
        lab.push_sample("keyboard", "a_down", 0, 0, 0, 205_000);
        lab.push_sample("keyboard", "space_down", 0, 0, 0, 210_000);
        assert_eq!(lab.rollover_peak, 3);
        lab.push_sample("keyboard", "w_up", 0, 0, 0, 220_000);
        assert_eq!(lab.active_keys.len(), 2);
    }
}
