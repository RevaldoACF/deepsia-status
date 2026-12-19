import { API_CACHE_TTL_MS, FETCH_TIMEOUT_MS, RAW_BASE } from "./config.js";

export async function fetchWithTimeout(
  url,
  { timeoutMs = FETCH_TIMEOUT_MS, cache = "no-store" } = {}
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { cache, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Try local asset first, then fall back to raw GitHub content.
 */
export async function fetchWithFallback(path, parseAs = "json") {
  const urls = [`./${path}`, `${RAW_BASE}/${path}`];
  for (const url of urls) {
    try {
      const res = await fetchWithTimeout(url);
      if (!res.ok) continue;
      return parseAs === "json" ? await res.json() : await res.text();
    } catch {
      // Move on to fallback URL
    }
  }
  return null;
}

function readCache(key) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.ts !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(key, data) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // Storage quota or private mode, skip silently
  }
}

/**
 * Fetch GitHub REST JSON with sessionStorage caching so repeat reloads
 * don't burn the 60 req/hr unauthenticated rate limit.
 */
export async function fetchGitHubJson(
  url,
  cacheKey,
  { ttlMs = API_CACHE_TTL_MS, fallback = null, force = false } = {}
) {
  const cached = readCache(cacheKey);
  if (!force && cached && Date.now() - cached.ts < ttlMs) {
    return cached.data;
  }

  try {
    const res = await fetchWithTimeout(url);
    if (!res.ok) {
      // Rate-limited or GitHub hiccup: serve stale cache if we have it
      return cached ? cached.data : fallback;
    }
    const data = await res.json();
    writeCache(cacheKey, data);
    return data;
  } catch {
    return cached ? cached.data : fallback;
  }
}
