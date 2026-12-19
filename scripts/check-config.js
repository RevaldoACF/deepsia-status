import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SERVICES } from "../assets/js/config.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function parseUpptimeSites(yamlText) {
  const sites = [];
  let inSites = false;
  let current = null;

  for (const rawLine of yamlText.split(/\r?\n/)) {
    if (/^sites:\s*$/.test(rawLine)) {
      inSites = true;
      continue;
    }
    if (inSites && /^\S/.test(rawLine)) {
      break;
    }
    if (!inSites) continue;

    const itemStart = rawLine.match(/^\s*-\s+([a-zA-Z0-9_-]+):\s*(.+)\s*$/);
    if (itemStart) {
      if (current) sites.push(current);
      current = { [itemStart[1]]: itemStart[2].trim() };
      continue;
    }

    const prop = rawLine.match(/^\s{4,}([a-zA-Z0-9_-]+):\s*(.+)\s*$/);
    if (prop && current) {
      current[prop[1]] = prop[2].trim();
    }
  }

  if (current) sites.push(current);
  return sites;
}

const errors = [];
const warnings = [];

const upptimePath = path.join(rootDir, ".upptimerc.yml");
const upptimeText = fs.readFileSync(upptimePath, "utf8");
const upptimeSites = parseUpptimeSites(upptimeText);

const seenConfigSlugs = new Set();
for (const svc of SERVICES) {
  if (seenConfigSlugs.has(svc.slug)) {
    errors.push(`Duplicate slug "${svc.slug}" in assets/js/config.js`);
  }
  seenConfigSlugs.add(svc.slug);

  const match = upptimeSites.find((site) => site.slug === svc.slug);
  if (!match) {
    errors.push(`Service "${svc.slug}" in config.js is missing from .upptimerc.yml`);
  } else if (match.url !== svc.url) {
    errors.push(
      `URL mismatch for "${svc.slug}": config.js has ${svc.url}, .upptimerc.yml has ${match.url}`
    );
  }

  const historyFile = path.join(rootDir, "history", `${svc.slug}.yml`);
  if (!fs.existsSync(historyFile)) {
    warnings.push(`history/${svc.slug}.yml does not exist yet (Upptime will generate it on the next run)`);
  }
}

for (const site of upptimeSites) {
  if (!SERVICES.some((svc) => svc.slug === site.slug)) {
    errors.push(`Site "${site.slug}" in .upptimerc.yml is missing from assets/js/config.js`);
  }
}

const summaryPath = path.join(rootDir, "history", "summary.json");
try {
  const summary = JSON.parse(fs.readFileSync(summaryPath, "utf8"));
  if (!Array.isArray(summary)) {
    errors.push("history/summary.json must be a JSON array");
  }
} catch (err) {
  errors.push(`history/summary.json is invalid JSON: ${err.message}`);
}

for (const warning of warnings) {
  console.warn(`WARN: ${warning}`);
}

if (errors.length > 0) {
  for (const error of errors) {
    console.error(`ERROR: ${error}`);
  }
  process.exit(1);
}

console.log(`Config OK: ${SERVICES.length} services synced between config.js and .upptimerc.yml`);
