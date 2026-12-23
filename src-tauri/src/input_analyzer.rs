use crate::models::RawInputSample;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

/// Fixed-capacity ring buffer storing microsecond QPC Raw Input events without unbounded growth.
#[derive(Debug, Clone)]
pub struct QpcRingBuffer {
    capacity: usize,
    items: Vec<RawInputSample>,
    cursor: usize,
    full: bool,
}

impl QpcRingBuffer {
    pub fn new(capacity: usize) -> Self {
        let cap = capacity.max(64);
        Self {
            capacity: cap,
            items: Vec::with_capacity(cap),
            cursor: 0,
            full: false,
        }
    }

    pub fn push(&mut self, sample: RawInputSample) {
        if self.items.len() < self.capacity {
            self.items.push(sample);
            self.cursor = self.items.len() % self.capacity;
            if self.items.len() == self.capacity {
                self.full = true;
            }
        } else {
            self.items[self.cursor] = sample;
            self.cursor = (self.cursor + 1) % self.capacity;
            self.full = true;
        }
    }

    pub fn clear(&mut self) {
        self.items.clear();
        self.cursor = 0;
        self.full = false;
    }

    pub fn len(&self) -> usize {
        self.items.len()
    }

    pub fn is_empty(&self) -> bool {
        self.items.is_empty()
    }

    /// Returns samples in chronological order (oldest first).
    pub fn ordered(&self) -> Vec<&RawInputSample> {
        if !self.full {
            self.items.iter().collect()
        } else {
            let mut out = Vec::with_capacity(self.capacity);
            out.extend(&self.items[self.cursor..]);
            out.extend(&self.items[..self.cursor]);
            out
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PollingBin {
    pub label: String,
    pub nominal_hz: u32,
    pub min_hz: f64,
    pub max_hz: f64,
    pub count: usize,
    pub percent: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatterReport {
    pub button_code: String,
    pub total_presses: usize,
    pub intervals_under_15ms: usize,
    pub intervals_under_40ms: usize,
    pub shortest_interval_ms: Option<f64>,
    pub risk_level: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JitterBurst {
    pub start_index: usize,
    pub end_index: usize,
    pub peak_delta_us: f64,
    pub duration_ms: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InputDeepAnalysis {
    pub sample_count: usize,
    pub polling_avg_hz: f64,
    pub polling_p95_hz: f64,
    pub polling_p99_hz: f64,
    pub interval_min_us: f64,
    pub interval_median_us: f64,
    pub interval_p99_us: f64,
    pub interval_max_us: f64,
    pub jitter_std_dev_us: f64,
    pub consistency_score: u8,
    pub histogram: Vec<PollingBin>,
    pub jitter_bursts: Vec<JitterBurst>,
    pub chatter_reports: Vec<ChatterReport>,
    pub estimated_missed_reports: usize,
    pub detected_polling_tier: u32,
}

/// Tracks live active keys on the Tastiera for N-Key Rollover testing.
#[derive(Debug, Clone, Default)]
pub struct RolloverTracker {
    active_keys: BTreeSet<String>,
    peak_simultaneous: usize,
    press_counts: BTreeMap<String, usize>,
    total_presses: usize,
}

impl RolloverTracker {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn key_down(&mut self, key_code: &str) {
        if self.active_keys.insert(key_code.to_string()) {
            self.total_presses += 1;
            *self.press_counts.entry(key_code.to_string()).or_insert(0) += 1;
            if self.active_keys.len() > self.peak_simultaneous {
                self.peak_simultaneous = self.active_keys.len();
            }
        }
    }

    pub fn key_up(&mut self, key_code: &str) {
        self.active_keys.remove(key_code);
    }

    pub fn reset(&mut self) {
        self.active_keys.clear();
        self.peak_simultaneous = 0;
        self.press_counts.clear();
        self.total_presses = 0;
    }

    pub fn current_held(&self) -> usize {
        self.active_keys.len()
    }

    pub fn peak_rollover(&self) -> usize {
        self.peak_simultaneous
    }

    pub fn total_presses(&self) -> usize {
        self.total_presses
    }

    pub fn top_keys(&self, limit: usize) -> Vec<(String, usize)> {
        let mut pairs: Vec<(String, usize)> = self
            .press_counts
            .iter()
            .map(|(k, v)| (k.clone(), *v))
            .collect();
        pairs.sort_by(|a, b| b.1.cmp(&a.1));
        pairs.truncate(limit);
        pairs
    }
}

/// Snaps a measured Hz value to the closest standard USB polling tier.
pub fn snap_polling_tier(hz: f64) -> u32 {
    const TIERS: [u32; 7] = [125, 250, 500, 1000, 2000, 4000, 8000];
    let mut best = 1000u32;
    let mut min_dist = f64::MAX;
    for tier in TIERS {
        let dist = (hz - tier as f64).abs();
        if dist < min_dist {
            min_dist = dist;
            best = tier;
        }
    }
    best
}

fn percentile_sorted(sorted: &[f64], p: f64) -> f64 {
    if sorted.is_empty() {
        return 0.0;
    }
    let idx = ((sorted.len() - 1) as f64 * p.clamp(0.0, 1.0)).round() as usize;
    sorted[idx]
}

fn build_histogram(hz_values: &[f64]) -> Vec<PollingBin> {
    let specs: [(&'static str, u32, f64, f64); 7] = [
        ("125 Hz", 125, 0.0, 190.0),
        ("250 Hz", 250, 190.0, 380.0),
        ("500 Hz", 500, 380.0, 760.0),
        ("1000 Hz", 1000, 760.0, 1500.0),
        ("2000 Hz", 2000, 1500.0, 3000.0),
        ("4000 Hz", 4000, 3000.0, 6000.0),
        ("8000 Hz", 8000, 6000.0, f64::MAX),
    ];

    let total = hz_values.len().max(1) as f64;
    specs
        .iter()
        .map(|&(label, nominal_hz, min_hz, max_hz)| {
            let count = hz_values
                .iter()
                .filter(|&&hz| hz >= min_hz && hz < max_hz)
                .count();
            PollingBin {
                label: label.into(),
                nominal_hz,
                min_hz,
                max_hz: if max_hz == f64::MAX { 16000.0 } else { max_hz },
                count,
                percent: ((count as f64 / total) * 1000.0).round() / 10.0,
            }
        })
        .collect()
}

/// Evaluates button chatter risk (specifically tuned for Mouse optical/mech switches).
pub fn analyze_button_chatter(samples: &[RawInputSample], qpc_frequency_hz: u64) -> Vec<ChatterReport> {
    if qpc_frequency_hz == 0 {
        return vec![];
    }

    let mut per_button: BTreeMap<String, Vec<u64>> = BTreeMap::new();
    for s in samples {
        if s.device_kind == "mouse_button" || s.device_kind == "keyboard_down" {
            per_button
                .entry(s.event_code.clone())
                .or_default()
                .push(s.timestamp_qpc);
        }
    }

    let mut reports = Vec::new();
    for (button_code, mut timestamps) in per_button {
        timestamps.sort_unstable();
        let total_presses = timestamps.len();
        let mut under_15 = 0usize;
        let mut under_40 = 0usize;
        let mut shortest_ms: Option<f64> = None;

        for pair in timestamps.windows(2) {
            let dt_ms = ((pair[1].saturating_sub(pair[0])) as f64 / qpc_frequency_hz as f64) * 1000.0;
            if shortest_ms.map(|s| dt_ms < s).unwrap_or(true) {
                shortest_ms = Some((dt_ms * 100.0).round() / 100.0);
            }
            if dt_ms < 15.0 {
                under_15 += 1;
            }
            if dt_ms < 40.0 {
                under_40 += 1;
            }
        }

        let risk_level = if under_15 > 0 {
            "CRITICAL_CHATTER"
        } else if under_40 > 0 {
            "ELEVATED_RISK"
        } else {
            "CLEAN"
        };

        reports.push(ChatterReport {
            button_code,
            total_presses,
            intervals_under_15ms: under_15,
            intervals_under_40ms: under_40,
            shortest_interval_ms: shortest_ms,
            risk_level: risk_level.into(),
        });
    }
    reports
}

/// Detects contiguous latency bursts where inter-event delta exceeds `nominal_us * 1.65`.
pub fn detect_jitter_bursts(deltas_us: &[f64], nominal_us: f64) -> Vec<JitterBurst> {
    if deltas_us.is_empty() || nominal_us <= 0.0 {
        return vec![];
    }
    let threshold = nominal_us * 1.65;
    let mut bursts = Vec::new();
    let mut start: Option<usize> = None;
    let mut peak = 0.0f64;
    let mut accum_us = 0.0f64;

    for (i, &d) in deltas_us.iter().enumerate() {
        if d > threshold {
            if start.is_none() {
                start = Some(i);
                peak = d;
                accum_us = d;
            } else {
                if d > peak {
                    peak = d;
                }
                accum_us += d;
            }
        } else if let Some(s) = start.take() {
            bursts.push(JitterBurst {
                start_index: s,
                end_index: i.saturating_sub(1),
                peak_delta_us: (peak * 10.0).round() / 10.0,
                duration_ms: ((accum_us / 1000.0) * 100.0).round() / 100.0,
            });
            peak = 0.0;
            accum_us = 0.0;
        }
    }

    if let Some(s) = start {
        bursts.push(JitterBurst {
            start_index: s,
            end_index: deltas_us.len() - 1,
            peak_delta_us: (peak * 10.0).round() / 10.0,
            duration_ms: ((accum_us / 1000.0) * 100.0).round() / 100.0,
        });
    }

    bursts
}

/// Full statistical analysis of captured Raw Input samples.
pub fn run_deep_input_analysis(samples: &[RawInputSample], qpc_frequency_hz: u64) -> InputDeepAnalysis {
    let valid_deltas: Vec<f64> = samples
        .iter()
        .map(|s| s.delta_us)
        .filter(|&d| d > 20.0 && d < 250_000.0)
        .collect();

    if valid_deltas.is_empty() {
        return InputDeepAnalysis {
            sample_count: samples.len(),
            polling_avg_hz: 0.0,
            polling_p95_hz: 0.0,
            polling_p99_hz: 0.0,
            interval_min_us: 0.0,
            interval_median_us: 0.0,
            interval_p99_us: 0.0,
            interval_max_us: 0.0,
            jitter_std_dev_us: 0.0,
            consistency_score: 0,
            histogram: build_histogram(&[]),
            jitter_bursts: vec![],
            chatter_reports: analyze_button_chatter(samples, qpc_frequency_hz),
            estimated_missed_reports: 0,
            detected_polling_tier: 1000,
        };
    }

    let mut sorted_deltas = valid_deltas.clone();
    sorted_deltas.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));

    let avg_us = valid_deltas.iter().sum::<f64>() / valid_deltas.len() as f64;
    let variance = valid_deltas
        .iter()
        .map(|d| {
            let diff = d - avg_us;
            diff * diff
        })
        .sum::<f64>()
        / valid_deltas.len() as f64;
    let std_dev_us = variance.sqrt();

    let mut hz_values: Vec<f64> = valid_deltas.iter().map(|d| 1_000_000.0 / d).collect();
    hz_values.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));

    let avg_hz = 1_000_000.0 / avg_us;
    let tier = snap_polling_tier(avg_hz);
    let nominal_us = 1_000_000.0 / tier as f64;

    let missed = valid_deltas
        .iter()
        .filter(|&&d| d > nominal_us * 1.55)
        .count();

    let cv = if avg_us > 0.0 { std_dev_us / avg_us } else { 1.0 };
    let consistency_score = ((1.0 - (cv * 1.45).min(1.0)) * 100.0).round() as u8;

    InputDeepAnalysis {
        sample_count: samples.len(),
        polling_avg_hz: (avg_hz * 10.0).round() / 10.0,
        polling_p95_hz: (percentile_sorted(&hz_values, 0.95) * 10.0).round() / 10.0,
        polling_p99_hz: (percentile_sorted(&hz_values, 0.99) * 10.0).round() / 10.0,
        interval_min_us: (sorted_deltas[0] * 10.0).round() / 10.0,
        interval_median_us: (percentile_sorted(&sorted_deltas, 0.50) * 10.0).round() / 10.0,
        interval_p99_us: (percentile_sorted(&sorted_deltas, 0.99) * 10.0).round() / 10.0,
        interval_max_us: (*sorted_deltas.last().unwrap() * 10.0).round() / 10.0,
        jitter_std_dev_us: (std_dev_us * 10.0).round() / 10.0,
        consistency_score,
        histogram: build_histogram(&hz_values),
        jitter_bursts: detect_jitter_bursts(&valid_deltas, nominal_us),
        chatter_reports: analyze_button_chatter(samples, qpc_frequency_hz),
        estimated_missed_reports: missed,
        detected_polling_tier: tier,
    }
}

/// Generates a compact JSON summary report suitable for peripheral troubleshooting.
pub fn format_analysis_json(analysis: &InputDeepAnalysis) -> String {
    serde_json::to_string_pretty(analysis).unwrap_or_else(|_| "{}".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mk_sample(ts: u64, delta_us: f64, kind: &str, code: &str) -> RawInputSample {
        RawInputSample {
            timestamp_qpc: ts,
            delta_us,
            device_kind: kind.into(),
            event_code: code.into(),
            dx: 1,
            dy: 0,
            wheel_delta: 0,
        }
    }

    #[test]
    fn ring_buffer_overwrites_oldest_chronologically() {
        let mut buf = QpcRingBuffer::new(64);
        for i in 0..80 {
            buf.push(mk_sample(i, 1000.0, "mouse_move", "MOVE"));
        }
        assert_eq!(buf.len(), 64);
        let ordered = buf.ordered();
        assert_eq!(ordered.first().unwrap().timestamp_qpc, 16);
        assert_eq!(ordered.last().unwrap().timestamp_qpc, 79);
    }

    #[test]
    fn analysis_detects_1000hz_jitter_and_chatter() {
        let qpc_hz = 10_000_000u64; // 100ns ticks
        let samples = vec![
            mk_sample(10_000, 1000.0, "mouse_move", "MOVE"),
            mk_sample(20_000, 1002.0, "mouse_move", "MOVE"),
            mk_sample(30_000, 998.0, "mouse_move", "MOVE"),
            mk_sample(52_000, 2200.0, "mouse_move", "MOVE"), // jitter burst
            mk_sample(100_000, 1000.0, "mouse_button", "LMB"),
            mk_sample(180_000, 1000.0, "mouse_button", "LMB"), // 8 ms -> critical chatter
        ];

        let report = run_deep_input_analysis(&samples, qpc_hz);
        assert_eq!(report.detected_polling_tier, 1000);
        assert!(!report.jitter_bursts.is_empty());
        assert_eq!(report.chatter_reports.len(), 1);
        assert_eq!(report.chatter_reports[0].risk_level, "CRITICAL_CHATTER");
    }

    #[test]
    fn rollover_tracker_records_peak_and_top_keys() {
        let mut rt = RolloverTracker::new();
        rt.key_down("KeyW");
        rt.key_down("KeyD");
        rt.key_down("Space");
        rt.key_down("KeyE");
        assert_eq!(rt.current_held(), 4);
        assert_eq!(rt.peak_rollover(), 4);
        rt.key_up("KeyD");
        rt.key_down("KeyD");
        assert_eq!(rt.peak_rollover(), 4);
        assert_eq!(rt.total_presses(), 5);
        assert_eq!(rt.top_keys(1)[0], ("KeyD".into(), 2));
    }
}
