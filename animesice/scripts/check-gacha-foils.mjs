// Garante que GACHA_FOILS em src/shared/gacha-foils.ts, backend e frontend
// permaneçam em sincronia.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHARED = join(root, "..", "src", "shared", "gacha-foils.ts");
const BACKEND = join(root, "..", "animesice-back", "src", "gacha", "gacha.constants.ts");
const FRONTEND = join(root, "src", "components", "gacha", "GachaCard.tsx");

function readFoils(path) {
  const source = readFileSync(path, "utf8");
  const array = /export const GACHA_FOILS\s*=\s*\[([\s\S]*?)\]/.exec(source);
  if (!array) return null;
  return [...array[1].matchAll(/['"]([A-Z_]+)['"]/g)].map((m) => m[1]);
}

const shared = readFoils(SHARED);
if (!shared) {
  throw new Error(`GACHA_FOILS não encontrado em ${SHARED}`);
}

const frontend = readFoils(FRONTEND);
if (!frontend) {
  throw new Error(`GACHA_FOILS não encontrado em ${FRONTEND}`);
}

if (frontend.join() !== shared.join()) {
  console.error("GACHA_FOILS divergiu da fonte compartilhada (src/shared/gacha-foils.ts).");
  console.error(`  shared  : ${shared.join(", ")}`);
  console.error(`  frontend: ${frontend.join(", ")}`);
  process.exit(1);
}

try {
  const backendSource = readFileSync(BACKEND, "utf8");
  const backend = readFoils(BACKEND);
  if (backend && backend.join() !== shared.join()) {
    console.error("GACHA_FOILS no backend divergiu de src/shared/gacha-foils.ts.");
    console.error(`  shared : ${shared.join(", ")}`);
    console.error(`  backend: ${backend.join(", ")}`);
    process.exit(1);
  }
  if (!backend && !backendSource.includes("shared/gacha-foils")) {
    throw new Error(`GACHA_FOILS não definido nem re-exportado em ${BACKEND}`);
  }
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  console.log("Backend ausente — validado apenas shared vs frontend");
}

console.log(`GACHA_FOILS em sincronia: ${shared.join(", ")}`);
