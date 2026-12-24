import { spawn, spawnSync } from "node:child_process";
import { watch } from "node:fs";
import { resolve } from "node:path";

const args = process.argv.slice(2);
let host = process.env.BIND_ADDR || process.env.HOST || "127.0.0.1";
let port = process.env.PORT || "3000";

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if ((arg === "--hostname" || arg === "-H") && args[i + 1]) {
    host = args[++i];
  } else if (arg.startsWith("--hostname=")) {
    host = arg.slice("--hostname=".length);
  } else if ((arg === "--port" || arg === "-p") && args[i + 1]) {
    port = args[++i];
  } else if (arg.startsWith("--port=")) {
    port = arg.slice("--port=".length);
  }
}

const mockPort = process.env.MOCK_BACKEND_PORT || "3001";
const env = {
  ...process.env,
  BIND_ADDR: host,
  PORT: port,
  INCLUDE_LOCAL_API: process.env.INCLUDE_LOCAL_API || "1",
  MOCK_BACKEND_PORT: mockPort,
  PUBLIC_API_URL: process.env.PUBLIC_API_URL || process.env.NEXT_PUBLIC_API_URL || `http://localhost:${mockPort}/api`,
  PUBLIC_SITE_URL: process.env.PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || `http://${host === "0.0.0.0" ? "localhost" : host}:${port}`,
};

let serverProcess = null;
let building = false;
let pendingRebuild = false;
let shuttingDown = false;
let debounceTimer = null;

function buildAndStart() {
  if (shuttingDown) return;
  if (building) {
    pendingRebuild = true;
    return;
  }
  building = true;
  const bundleRes = spawnSync(process.execPath, ["scripts/bundle.mjs"], { stdio: "inherit", env });
  if (bundleRes.status !== 0) {
    building = false;
    console.error("[dev] Falha no bundle JS/CSS.");
    return;
  }
  const cargoRes = spawnSync("cargo", ["build", "--locked"], { stdio: "inherit", env });
  if (cargoRes.status !== 0) {
    building = false;
    console.error("[dev] Falha na compilação Cargo.");
    return;
  }
  stopServer(() => {
    building = false;
    if (shuttingDown) return;
    if (pendingRebuild) {
      pendingRebuild = false;
      buildAndStart();
      return;
    }
    const bin = resolve("../target/debug/animesice");
    serverProcess = spawn(bin, [], { stdio: "inherit", env });
    serverProcess.on("exit", (code, signal) => {
      if (!shuttingDown && signal !== "SIGTERM" && code !== 0) {
        console.error(`[dev] Servidor encerrado (código=${code}, sinal=${signal})`);
      }
      serverProcess = null;
    });
  });
}

function stopServer(done) {
  if (!serverProcess) return done();
  const proc = serverProcess;
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(killTimer);
    done();
  };
  proc.once("exit", finish);
  proc.kill("SIGTERM");
  const killTimer = setTimeout(() => {
    try { proc.kill("SIGKILL"); } catch {}
    finish();
  }, 5000);
}

function schedule() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => buildAndStart(), 180);
}

// Watch recursivo (Node no Linux usa inotify por subdiretório). Também
// observamos arquivos de topo relevantes ao build.
for (const dir of ["app", "src", "server", "scripts"]) {
  try {
    watch(dir, { recursive: true }, (_event, file) => {
      if (!file) return;
      schedule();
    });
  } catch {
    // Fallback não-recursivo (sistemas sem suporte): observa só a raiz do dir.
    try { watch(dir, () => schedule()); } catch {}
  }
}
for (const file of ["package.json", "tsconfig.json"]) {
  try { watch(file, () => schedule()); } catch {}
}

function shutdown() {
  shuttingDown = true;
  clearTimeout(debounceTimer);
  stopServer(() => process.exit(0));
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

buildAndStart();
