export const REPO_OWNER = "RevaldoACF";
export const REPO_NAME = "deepsia-status";
export const RAW_BASE = `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/main`;
export const ISSUES_API = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/issues?state=all&per_page=30`;
export const RUNS_API = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/actions/workflows/uptime.yml/runs?per_page=1&status=completed`;

export const HISTORY_DAYS = 60;
export const FETCH_TIMEOUT_MS = 8000;
export const API_CACHE_TTL_MS = 5 * 60 * 1000;
export const REFRESH_INTERVAL_MS = 5 * 60 * 1000;
export const STALE_THRESHOLD_MS = 30 * 60 * 1000;

export const SERVICES = [
  {
    slug: "api",
    name: "API",
    host: "api.deepsia.my.id",
    url: "https://api.deepsia.my.id/health",
    aliases: ["api", "api.deepsia.my.id"],
  },
  {
    slug: "chat",
    name: "Benthos",
    host: "chat.deepsia.my.id",
    url: "https://chat.deepsia.my.id",
    aliases: ["chat", "benthos", "deepchat", "chat.deepsia.my.id"],
  },
  {
    slug: "console",
    name: "Console",
    host: "console.deepsia.my.id",
    url: "https://console.deepsia.my.id",
    aliases: ["console", "console.deepsia.my.id"],
  },
];
