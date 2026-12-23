import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

interface ProbeTarget {
  id: string;
  host: string;
  port: number;
  label: string;
  region: string;
}

const PROBE_TARGETS: ProbeTarget[] = [
  { id: 'cf', host: '1.1.1.1', port: 443, label: 'Cloudflare DNS', region: 'Anycast' },
  { id: 'google', host: '8.8.8.8', port: 443, label: 'Google DNS', region: 'Anycast' },
  { id: 'quad9', host: '9.9.9.9', port: 443, label: 'Quad9 DNS', region: 'Anycast' },
  {
    id: 'fn-eu-central',
    host: 'ec2.eu-central-1.amazonaws.com',
    port: 443,
    label: 'Fortnite EU Central',
    region: 'Frankfurt',
  },
  {
    id: 'fn-eu-west',
    host: 'ec2.eu-west-2.amazonaws.com',
    port: 443,
    label: 'Fortnite EU West',
    region: 'London',
  },
];

function tcpPingOnce(host: string, port: number, timeoutMs = 1200): Promise<number | null> {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint();
    const socket = new net.Socket();
    let settled = false;

    const finish = (val: number | null) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(val);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => {
      const elapsedMs = Number(process.hrtime.bigint() - start) / 1_000_000;
      finish(Math.round(elapsedMs * 100) / 100);
    });
    socket.once('timeout', () => finish(null));
    socket.once('error', () => finish(null));
    socket.connect(port, host);
  });
}

async function probeTarget(target: ProbeTarget, attempts = 4) {
  const samples: number[] = [];
  for (let i = 0; i < attempts; i++) {
    const rtt = await tcpPingOnce(target.host, target.port);
    if (rtt !== null) samples.push(rtt);
  }
  const received = samples.length;
  const loss = Math.round(((attempts - received) / attempts) * 1000) / 10;
  if (received === 0) {
    return {
      ...target,
      sent: attempts,
      received: 0,
      lossPercent: 100,
      minMs: null,
      avgMs: null,
      maxMs: null,
      jitterMs: null,
      samples,
      reachable: false,
    };
  }
  const minMs = Math.min(...samples);
  const maxMs = Math.max(...samples);
  const avgMs = Math.round((samples.reduce((a, b) => a + b, 0) / received) * 100) / 100;
  let jitterMs = 0;
  if (received > 1) {
    let diffSum = 0;
    for (let i = 1; i < received; i++) {
      diffSum += Math.abs(samples[i] - samples[i - 1]);
    }
    jitterMs = Math.round((diffSum / (received - 1)) * 100) / 100;
  }
  return {
    ...target,
    sent: attempts,
    received,
    lossPercent: loss,
    minMs,
    avgMs,
    maxMs,
    jitterMs,
    samples,
    reachable: true,
  };
}

const RUST_SOURCE_FILES = [
  'src-tauri/Cargo.toml',
  'src-tauri/tauri.conf.json',
  'src-tauri/build.rs',
  'src-tauri/README.md',
  'src-tauri/src/main.rs',
  'src-tauri/src/lib.rs',
  'src-tauri/src/error.rs',
  'src-tauri/src/models.rs',
  'src-tauri/src/telemetry.rs',
  'src-tauri/src/diagnostics.rs',
  'src-tauri/src/scheduler.rs',
  'src-tauri/src/input_lab.rs',
  'src-tauri/src/input_analyzer.rs',
  'src-tauri/src/tweaks.rs',
  'src-tauri/src/reg_native.rs',
  'src-tauri/src/win_exec.rs',
  'src-tauri/src/batch_engine.rs',
  'src-tauri/src/license.rs',
  'src-tauri/src/mod_kbm.rs',
  'src-tauri/src/mod_cpu.rs',
  'src-tauri/src/mod_gpu.rs',
  'src-tauri/src/mod_timer.rs',
  'src-tauri/src/mod_ping.rs',
  'src-tauri/src/mod_process.rs',
  'src-tauri/src/mod_fps_boost.rs',
  'src-tauri/src/tweak_commands.rs',
  'src-tauri/src/network.rs',
  'src-tauri/src/dns_bench.rs',
  'src-tauri/src/backup.rs',
  'src-tauri/src/benchmark.rs',
  'src-tauri/src/profiles.rs',
  'src-tauri/src/crosshair_overlay.rs',
  'src-tauri/src/crosshair_presets.rs',
  'src-tauri/src/fortnite_config.rs',
  'src-tauri/src/fortnite_engine.rs',
  'src-tauri/src/nvidia_nip.rs',
];

let prevCpuTotals: { idle: number; total: number } | null = null;

function readCpuUsagePercent(): number {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const c of cpus) {
    const t = c.times;
    idle += t.idle;
    total += t.user + t.nice + t.sys + t.irq + t.idle;
  }
  if (!prevCpuTotals) {
    prevCpuTotals = { idle, total };
    const load1m = os.loadavg()[0] || 0;
    const est = cpus.length > 0 ? (load1m / cpus.length) * 100 : 0;
    return Math.max(0, Math.min(100, Math.round(est * 10) / 10));
  }
  const idleDelta = idle - prevCpuTotals.idle;
  const totalDelta = total - prevCpuTotals.total;
  prevCpuTotals = { idle, total };
  if (totalDelta <= 0) return 0;
  const pct = (1 - idleDelta / totalDelta) * 100;
  return Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
}

async function createServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'ApexPulse 13400F Server' });
  });

  app.get('/api/system-telemetry', (_req, res) => {
    const cpus = os.cpus();
    const totalMemGb = Math.round((os.totalmem() / (1024 ** 3)) * 10) / 10;
    const freeMemGb = Math.round((os.freemem() / (1024 ** 3)) * 10) / 10;
    const usedMemGb = Math.round((totalMemGb - freeMemGb) * 10) / 10;
    const ramUsedPct = totalMemGb > 0 ? Math.round((usedMemGb / totalMemGb) * 1000) / 10 : 0;

    res.json({
      measuredAt: new Date().toISOString(),
      platform: os.platform(),
      osRelease: os.release(),
      uptimeSeconds: Math.round(os.uptime()),
      cpuModel: cpus[0]?.model?.trim() || 'Host CPU',
      logicalThreads: cpus.length,
      cpuUsagePct: readCpuUsagePercent(),
      ramTotalGb: totalMemGb,
      ramUsedGb: usedMemGb,
      ramUsedPct,
      gpuUsagePct: null,
      cpuTempC: null,
      gpuTempC: null,
      dpcLatencyUs: null,
      windowsDesktopRequired: os.platform() !== 'win32',
    });
  });

  app.get('/api/network/probe', async (_req, res) => {
    try {
      const results = await Promise.all(PROBE_TARGETS.map((t) => probeTarget(t, 4)));
      res.json({
        measuredAt: new Date().toISOString(),
        source: 'server-tcp-connect',
        results,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Probe error' });
    }
  });

  app.get('/api/rust-sources', (_req, res) => {
    const files = RUST_SOURCE_FILES.map((relPath) => {
      const fullPath = path.resolve(__dirname, relPath);
      if (!fs.existsSync(fullPath)) {
        return { path: relPath, sizeBytes: 0, lines: 0, content: '' };
      }
      const content = fs.readFileSync(fullPath, 'utf-8');
      return {
        path: relPath,
        sizeBytes: Buffer.byteLength(content, 'utf-8'),
        lines: content.split('\n').length,
        content,
      };
    });
    res.json({ files });
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ApexPulse 13400F listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
