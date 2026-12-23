use crate::error::{ApexError, ApexResult};
use std::process::Command;
use std::time::{Duration, Instant};

/// Win32 process creation flag that prevents any console/PowerShell window from flashing on screen.
pub const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Creates a `std::process::Command` that runs completely hidden on Windows (`CREATE_NO_WINDOW`).
pub fn hidden_command(program: &str) -> Command {
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

/// Captured output from a bounded-timeout external command execution.
#[derive(Debug, Clone)]
pub struct BoundedCommandOutput {
    pub success: bool,
    pub exit_code: Option<i32>,
    pub stdout: String,
    pub stderr: String,
}

/// Runs any `std::process::Command` with `CREATE_NO_WINDOW` (on Windows), non-blocking pipe readers,
/// and a strict `timeout` that kills hung child processes instead of freezing the UI.
pub fn run_command_with_timeout(
    mut cmd: Command,
    timeout: Duration,
    context: &str,
) -> ApexResult<BoundedCommandOutput> {
    use std::io::Read;
    use std::process::Stdio;

    cmd.stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = cmd.spawn().map_err(|e| ApexError::Win32 {
        context: context.into(),
        message: format!("Impossibile avviare processo: {}", e),
    })?;

    let stdout_handle = child.stdout.take().map(|mut pipe| {
        std::thread::spawn(move || {
            let mut buf = String::new();
            let _ = pipe.read_to_string(&mut buf);
            buf
        })
    });
    let stderr_handle = child.stderr.take().map(|mut pipe| {
        std::thread::spawn(move || {
            let mut buf = String::new();
            let _ = pipe.read_to_string(&mut buf);
            buf
        })
    });

    let started = Instant::now();
    let status = loop {
        match child.try_wait() {
            Ok(Some(st)) => break st,
            Ok(None) => {
                if started.elapsed() >= timeout {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Err(ApexError::Win32 {
                        context: context.into(),
                        message: format!(
                            "Timeout dopo {}s durante '{}': processo terminato.",
                            timeout.as_secs(),
                            context
                        ),
                    });
                }
                std::thread::sleep(Duration::from_millis(20));
            }
            Err(e) => {
                let _ = child.kill();
                return Err(ApexError::Win32 {
                    context: context.into(),
                    message: e.to_string(),
                });
            }
        }
    };

    let stdout = stdout_handle
        .and_then(|h| h.join().ok())
        .unwrap_or_default()
        .trim()
        .to_string();
    let stderr = stderr_handle
        .and_then(|h| h.join().ok())
        .unwrap_or_default()
        .trim()
        .to_string();

    Ok(BoundedCommandOutput {
        success: status.success(),
        exit_code: status.code(),
        stdout,
        stderr,
    })
}

/// Marker prefixes emitted by our single batched PowerShell script to report per-tweak progress live.
pub const PS_MARKER_OK: &str = "@@AP_TWEAK_OK::";
pub const PS_MARKER_ERR: &str = "@@AP_TWEAK_ERR::";

/// One logical tweak command block to execute inside the single batched hidden PowerShell script.
#[derive(Debug, Clone)]
pub struct BatchedPsStep {
    pub id: String,
    pub script_body: String,
}

/// Result of one step parsed from the live stdout stream of the batched PowerShell script.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum BatchedStepOutcome {
    Ok(String),
    Err(String, String),
}

/// Parses a single stdout line produced by the batched PowerShell script.
pub fn parse_batched_marker_line(line: &str) -> Option<BatchedStepOutcome> {
    let trimmed = line.trim();
    if let Some(id) = trimmed.strip_prefix(PS_MARKER_OK) {
        return Some(BatchedStepOutcome::Ok(id.trim().to_string()));
    }
    if let Some(rest) = trimmed.strip_prefix(PS_MARKER_ERR) {
        let mut parts = rest.splitn(2, "::");
        let id = parts.next()?.trim().to_string();
        let msg = parts
            .next()
            .unwrap_or("Errore comando PowerShell")
            .trim()
            .to_string();
        return Some(BatchedStepOutcome::Err(id, msg));
    }
    None
}

/// Escapes a string safely for single-quoted PowerShell literals.
pub fn escape_ps_single_quoted(input: &str) -> String {
    input.replace('\'', "''")
}

/// Builds ONE self-contained PowerShell script executing all external tweak commands in order,
/// emitting `@@AP_TWEAK_OK::<id>` or `@@AP_TWEAK_ERR::<id>::<msg>` immediately after each step.
/// Avoids intermediate `powercfg -setactive SCHEME_CURRENT` calls and runs a single flush at the end.
pub fn build_batched_powershell_script(
    steps: &[BatchedPsStep],
    flush_power_scheme: bool,
) -> String {
    let mut out = String::with_capacity(steps.len() * 260 + 512);
    // UTF-8 BOM helps Windows PowerShell 5.1 parse accented strings cleanly.
    out.push('\u{FEFF}');
    out.push_str("$ErrorActionPreference = 'Stop'\r\n");
    out.push_str("$PSNativeCommandUseErrorActionPreference = $false\r\n");
    out.push_str("$ProgressPreference = 'SilentlyContinue'\r\n");
    out.push_str("$ConfirmPreference = 'None'\r\n");
    out.push_str("[Console]::OutputEncoding = [System.Text.Encoding]::UTF8\r\n\r\n");

    for step in steps {
        let safe_id = escape_ps_single_quoted(&step.id);
        out.push_str(&format!("# --- Tweak: {} ---\r\n", step.id));
        out.push_str("$global:LASTEXITCODE = 0\r\n");
        out.push_str("try {\r\n");
        out.push_str("  ");
        out.push_str(step.script_body.trim());
        out.push_str("\r\n");
        out.push_str("  if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) {\r\n");
        out.push_str("    throw \"Exit code $LASTEXITCODE\"\r\n");
        out.push_str("  }\r\n");
        out.push_str(&format!(
            "  [Console]::Out.WriteLine('{}{}')\r\n",
            PS_MARKER_OK, safe_id
        ));
        out.push_str("} catch {\r\n");
        out.push_str("  $apErrMsg = ($_.Exception.Message -replace '[\\r\\n]+', ' ').Trim()\r\n");
        out.push_str("  if (-not $apErrMsg) { $apErrMsg = 'Comando fallito' }\r\n");
        out.push_str(&format!(
            "  [Console]::Out.WriteLine('{}{}::' + $apErrMsg)\r\n",
            PS_MARKER_ERR, safe_id
        ));
        out.push_str("}\r\n\r\n");
    }

    if flush_power_scheme {
        out.push_str("try { powercfg -setactive SCHEME_CURRENT | Out-Null } catch {}\r\n");
    }
    out
}

/// Runs a single short PowerShell command completely hidden (`CREATE_NO_WINDOW`) with bounded timeout.
pub fn run_hidden_powershell_command(command: &str, context: &str) -> ApexResult<String> {
    #[cfg(windows)]
    {
        let wrapped = format!(
            "$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; $ConfirmPreference = 'None'; {}",
            command
        );
        let mut cmd = hidden_command("powershell.exe");
        cmd.args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-ExecutionPolicy",
            "Bypass",
            "-Command",
            &wrapped,
        ]);
        let output = run_command_with_timeout(cmd, Duration::from_secs(25), context)?;
        if output.success {
            Ok(output.stdout)
        } else {
            let detail = if !output.stderr.is_empty() {
                output.stderr
            } else if !output.stdout.is_empty() {
                output.stdout
            } else {
                format!("Exit code {:?}", output.exit_code)
            };
            Err(ApexError::Win32 {
                context: context.into(),
                message: format!("Comando fallito: {}", detail),
            })
        }
    }
    #[cfg(not(windows))]
    {
        let _ = command;
        Err(ApexError::Win32 {
            context: context.into(),
            message: "L'applicazione reale dei tweak è disponibile solo su Windows 11.".into(),
        })
    }
}

/// RAII guard that removes the temporary `.ps1` file when execution completes or fails.
#[cfg(windows)]
struct TempScriptGuard(std::path::PathBuf);

#[cfg(windows)]
impl Drop for TempScriptGuard {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

/// Executes ALL batched steps inside ONE single hidden `powershell.exe -File <temp.ps1>` process
/// (bypassing the 32KB command-line limit) with `CREATE_NO_WINDOW (0x08000000)` and bounded 180s timeout,
/// invoking `on_step` immediately as each marker line arrives on stdout.
pub fn run_batched_powershell_steps<F>(
    steps: &[BatchedPsStep],
    flush_power_scheme: bool,
    mut on_step: F,
) -> ApexResult<()>
where
    F: FnMut(BatchedStepOutcome),
{
    if steps.is_empty() {
        return Ok(());
    }

    #[cfg(windows)]
    {
        use std::io::{BufRead, BufReader, Read};
        use std::process::Stdio;
        use std::sync::mpsc;
        use std::time::{SystemTime, UNIX_EPOCH};

        let script = build_batched_powershell_script(steps, flush_power_scheme);
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let temp_path = std::env::temp_dir().join(format!(
            "apexpulse_batch_{}_{}.ps1",
            std::process::id(),
            nonce
        ));
        std::fs::write(&temp_path, script.as_bytes()).map_err(|e| ApexError::Win32 {
            context: "write_batched_ps1".into(),
            message: e.to_string(),
        })?;
        let _guard = TempScriptGuard(temp_path.clone());

        let mut cmd = hidden_command("powershell.exe");
        cmd.args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
        ])
        .arg(&temp_path)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

        let mut child = cmd.spawn().map_err(|e| ApexError::Win32 {
            context: "spawn_batched_powershell".into(),
            message: e.to_string(),
        })?;

        let (tx, rx) = mpsc::channel::<BatchedStepOutcome>();
        let stdout_thread = child.stdout.take().map(|stdout| {
            std::thread::spawn(move || {
                let reader = BufReader::new(stdout);
                for line_res in reader.lines() {
                    if let Ok(line) = line_res {
                        if let Some(outcome) = parse_batched_marker_line(&line) {
                            let _ = tx.send(outcome);
                        }
                    }
                }
            })
        });

        let stderr_thread = child.stderr.take().map(|mut stderr| {
            std::thread::spawn(move || {
                let mut s = String::new();
                let _ = stderr.read_to_string(&mut s);
                s.trim().to_string()
            })
        });

        let mut reported = std::collections::HashSet::<String>::new();
        let batch_timeout = Duration::from_secs(180);
        let started = Instant::now();
        let mut timed_out = false;

        loop {
            while let Ok(outcome) = rx.try_recv() {
                match &outcome {
                    BatchedStepOutcome::Ok(id) => {
                        reported.insert(id.clone());
                    }
                    BatchedStepOutcome::Err(id, _) => {
                        reported.insert(id.clone());
                    }
                }
                on_step(outcome);
            }

            match child.try_wait() {
                Ok(Some(_)) => break,
                Ok(None) => {
                    if started.elapsed() >= batch_timeout {
                        let _ = child.kill();
                        let _ = child.wait();
                        timed_out = true;
                        break;
                    }
                    std::thread::sleep(Duration::from_millis(25));
                }
                Err(_) => {
                    let _ = child.kill();
                    let _ = child.wait();
                    break;
                }
            }
        }

        if let Some(h) = stdout_thread {
            let _ = h.join();
        }
        while let Ok(outcome) = rx.try_recv() {
            match &outcome {
                BatchedStepOutcome::Ok(id) => {
                    reported.insert(id.clone());
                }
                BatchedStepOutcome::Err(id, _) => {
                    reported.insert(id.clone());
                }
            }
            on_step(outcome);
        }

        let stderr_text = stderr_thread
            .and_then(|h| h.join().ok())
            .unwrap_or_default();

        for step in steps {
            if !reported.contains(&step.id) {
                let msg = if timed_out {
                    "Timeout script batch PowerShell (180s): comando interrotto per evitare blocchi."
                        .into()
                } else if !stderr_text.is_empty() {
                    stderr_text.clone()
                } else {
                    "Nessuna conferma ricevuta dallo script batch PowerShell".into()
                };
                on_step(BatchedStepOutcome::Err(step.id.clone(), msg));
            }
        }
        if timed_out {
            return Err(ApexError::Win32 {
                context: "run_batched_powershell_steps".into(),
                message: "Timeout batch script PowerShell dopo 180s.".into(),
            });
        }
        Ok(())
    }

    #[cfg(not(windows))]
    {
        let _ = flush_power_scheme;
        for step in steps {
            on_step(BatchedStepOutcome::Err(
                step.id.clone(),
                "Esecuzione batch Windows disponibile solo su Windows 11.".into(),
            ));
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn batched_script_includes_markers_and_single_power_flush() {
        let steps = vec![
            BatchedPsStep {
                id: "tweak_a".into(),
                script_body:
                    "powercfg -setacvalueindex SCHEME_CURRENT SUB_PROCESSOR CPMINCORES 100".into(),
            },
            BatchedPsStep {
                id: "tweak_b".into(),
                script_body: "Stop-Service DiagTrack -Force -ErrorAction SilentlyContinue".into(),
            },
        ];
        let ps = build_batched_powershell_script(&steps, true);
        assert!(ps.starts_with('\u{FEFF}'));
        assert!(ps.contains("@@AP_TWEAK_OK::tweak_a"));
        assert!(ps.contains("@@AP_TWEAK_ERR::tweak_b::"));
        assert!(ps.contains("powercfg -setactive SCHEME_CURRENT"));
        assert_eq!(ps.matches("powercfg -setactive SCHEME_CURRENT").count(), 1);
    }

    #[test]
    fn marker_parser_extracts_ok_and_error_outcomes() {
        assert_eq!(
            parse_batched_marker_line("@@AP_TWEAK_OK::kbm_epp_off"),
            Some(BatchedStepOutcome::Ok("kbm_epp_off".into()))
        );
        assert_eq!(
            parse_batched_marker_line("@@AP_TWEAK_ERR::proc_wsearch::Access denied"),
            Some(BatchedStepOutcome::Err(
                "proc_wsearch".into(),
                "Access denied".into()
            ))
        );
        assert_eq!(parse_batched_marker_line("random output"), None);
    }
}
