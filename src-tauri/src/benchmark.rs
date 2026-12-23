use serde::{Deserialize, Serialize};

/// Real FPS & frametime metrics parsed from a PresentMon / CapFrameX CSV or entered manually.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BenchmarkMetrics {
    pub avg_fps: f64,
    pub one_percent_low: f64,
    pub avg_frametime_ms: f64,
    pub sample_count: usize,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BenchmarkDelta {
    pub avg_fps_diff: f64,
    pub avg_fps_percent: f64,
    pub one_percent_low_diff: f64,
    pub frametime_ms_diff: f64,
    pub verdict: String,
}

/// Computes avg FPS, 1% low FPS (from 99th percentile worst frametime), and mean frametime in ms.
pub fn compute_metrics_from_frametimes(frametimes_ms: &[f64], source: &str) -> Option<BenchmarkMetrics> {
    let mut valid: Vec<f64> = frametimes_ms
        .iter()
        .copied()
        .filter(|&v| v.is_finite() && v > 0.1 && v < 1000.0)
        .collect();
    if valid.is_empty() {
        return None;
    }

    let avg_frametime_ms = valid.iter().sum::<f64>() / valid.len() as f64;
    let avg_fps = 1000.0 / avg_frametime_ms;

    // Sort ascending: slowest 1% of frames (at least 1 frame) determines 1% low FPS
    valid.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let worst_count = ((valid.len() as f64) * 0.01).ceil().max(1.0) as usize;
    let start_idx = valid.len().saturating_sub(worst_count);
    let tail = &valid[start_idx..];
    let p99_avg_ms = tail.iter().sum::<f64>() / tail.len().max(1) as f64;
    let one_percent_low = 1000.0 / p99_avg_ms;

    Some(BenchmarkMetrics {
        avg_fps: (avg_fps * 10.0).round() / 10.0,
        one_percent_low: (one_percent_low * 10.0).round() / 10.0,
        avg_frametime_ms: (avg_frametime_ms * 100.0).round() / 100.0,
        sample_count: valid.len(),
        source: source.into(),
    })
}

/// Parses a PresentMon (`msBetweenPresents`), CapFrameX (`FrameTime`), or single-column frametime CSV.
pub fn parse_frametime_csv(csv_text: &str) -> Option<BenchmarkMetrics> {
    let mut lines = csv_text.lines().map(str::trim).filter(|l| !l.is_empty());
    let first = lines.next()?;

    let headers: Vec<String> = first
        .split(',')
        .map(|h| h.trim().trim_matches('"').to_lowercase())
        .collect();

    let col_idx = headers.iter().position(|h| {
        h == "msbetweenpresents"
            || h == "frametime"
            || h == "frame_time_ms"
            || h == "frametimems"
            || h == "ms"
    });

    let mut samples = Vec::new();
    if let Some(idx) = col_idx {
        for line in lines {
            if let Some(raw) = line.split(',').nth(idx) {
                if let Ok(val) = raw.trim().trim_matches('"').parse::<f64>() {
                    samples.push(val);
                }
            }
        }
        return compute_metrics_from_frametimes(&samples, "presentmon_csv");
    }

    // Fallback: single-column raw numeric frametime list (include first line)
    if let Ok(val) = first.parse::<f64>() {
        samples.push(val);
    }
    for line in lines {
        if let Ok(val) = line.split(',').next().unwrap_or("").trim().parse::<f64>() {
            samples.push(val);
        }
    }
    compute_metrics_from_frametimes(&samples, "raw_csv")
}

/// Computes exact before/after delta.
pub fn compute_benchmark_delta(before: &BenchmarkMetrics, after: &BenchmarkMetrics) -> BenchmarkDelta {
    let avg_fps_diff = ((after.avg_fps - before.avg_fps) * 10.0).round() / 10.0;
    let avg_fps_percent = if before.avg_fps > 0.0 {
        (((after.avg_fps - before.avg_fps) / before.avg_fps) * 1000.0).round() / 10.0
    } else {
        0.0
    };
    let one_percent_low_diff = ((after.one_percent_low - before.one_percent_low) * 10.0).round() / 10.0;
    let frametime_ms_diff = ((after.avg_frametime_ms - before.avg_frametime_ms) * 100.0).round() / 100.0;

    let verdict = if avg_fps_diff > 1.5 || one_percent_low_diff > 2.0 || frametime_ms_diff < -0.15 {
        "Migliorato"
    } else if avg_fps_diff < -1.5 || one_percent_low_diff < -2.0 || frametime_ms_diff > 0.15 {
        "Peggiorato"
    } else {
        "Invariato"
    };

    BenchmarkDelta {
        avg_fps_diff,
        avg_fps_percent,
        one_percent_low_diff,
        frametime_ms_diff,
        verdict: verdict.into(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_presentmon_csv_and_computes_delta() {
        let before_csv = "Application,msBetweenPresents\nFortnite,5.0\nFortnite,5.0\nFortnite,10.0\n";
        let after_csv = "Application,msBetweenPresents\nFortnite,4.0\nFortnite,4.0\nFortnite,5.0\n";
        let b = parse_frametime_csv(before_csv).expect("before");
        let a = parse_frametime_csv(after_csv).expect("after");
        assert!(a.avg_fps > b.avg_fps);
        assert!(a.one_percent_low > b.one_percent_low);
        assert!(a.avg_frametime_ms < b.avg_frametime_ms);
        assert_eq!(compute_benchmark_delta(&b, &a).verdict, "Migliorato");
    }

    #[test]
    fn rejects_empty_csv() {
        assert!(parse_frametime_csv("").is_none());
        assert!(parse_frametime_csv("Application,msBetweenPresents\nFortnite,invalid\n").is_none());
    }
}
