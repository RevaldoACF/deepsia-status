/**
 * Parse flat Upptime YAML files like history/<slug>.yml.
 * Splits on the first colon only so URLs and ISO timestamps stay intact.
 */
export function parseSimpleYaml(text) {
  if (typeof text !== "string" || !text.trim()) return {};
  const result = {};

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const match = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (!match) continue;

    const key = match[1];
    let value = match[2].trim();
    if (!value) continue;

    // Strip wrapping single or double quotes when present
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    result[key] = value;
  }

  return result;
}

export function classifyIssue(issue) {
  const labels = (issue?.labels || []).map((l) => (l.name || "").toLowerCase());
  const titleLower = (issue?.title || "").toLowerCase();

  if (labels.includes("maintenance") || titleLower.includes("maintenance")) {
    return "maintenance";
  }
  if (
    labels.includes("status") ||
    labels.includes("incident") ||
    labels.includes("down")
  ) {
    return "down";
  }
  return null;
}

export function parseIssueMetadata(issue) {
  const body = issue?.body || "";
  const affectedMatch = body.match(/<!--\s*affected:\s*([^>]+?)\s*-->/i);
  const startMatch = body.match(/<!--\s*start:\s*([^>]+?)\s*-->/i);
  const endMatch = body.match(/<!--\s*end:\s*([^>]+?)\s*-->/i);

  const affected = affectedMatch
    ? affectedMatch[1]
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    : null;

  const cleanBody = body
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .trim();

  return {
    affected,
    start: startMatch ? startMatch[1].trim() : null,
    end: endMatch ? endMatch[1].trim() : null,
    cleanBody,
  };
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function issueAffectsService(issue, service, allServices = []) {
  const slug = service.slug.toLowerCase();
  const labels = (issue?.labels || []).map((l) => (l.name || "").toLowerCase());
  const serviceLabels = labels.filter((l) =>
    allServices.some((s) => s.slug.toLowerCase() === l)
  );
  const { affected } = parseIssueMetadata(issue);

  if (affected) {
    return affected.includes(slug) || affected.includes("all");
  }

  if (serviceLabels.length > 0) {
    return serviceLabels.includes(slug);
  }

  const title = (issue?.title || "").toLowerCase();
  const terms = [
    ...(service.aliases || []),
    service.name.toLowerCase(),
    service.host?.toLowerCase(),
  ].filter(Boolean);

  return terms.some((term) => {
    // Domain-style terms use substring match, short words use word boundaries
    if (term.includes(".")) return title.includes(term);
    return new RegExp(`\\b${escapeRegExp(term)}\\b`).test(title);
  });
}

function toValidDateKey(value) {
  if (!value || typeof value !== "string") return null;
  const isoPrefix = value.trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoPrefix)) return isoPrefix;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

export function issueActiveOnDate(issue, dateKey, todayKey) {
  const { start, end } = parseIssueMetadata(issue);
  const startKey = toValidDateKey(start) || toValidDateKey(issue?.created_at);
  const endKey =
    toValidDateKey(end) ||
    (issue?.state === "closed"
      ? toValidDateKey(issue?.closed_at)
      : todayKey) ||
    todayKey;

  return Boolean(startKey && dateKey >= startKey && dateKey <= endKey);
}

/**
 * Resolve current service status without lying green when telemetry fails to load.
 */
export function resolveServiceState({ yamlData, summaryItem, isMaintenance }) {
  if (isMaintenance) return "maintenance";

  const rawStatus = (yamlData?.status || summaryItem?.status || "")
    .toString()
    .toLowerCase();

  if (!rawStatus) return "unknown";
  if (rawStatus === "down") return "down";
  if (rawStatus === "degraded") return "degraded";
  if (rawStatus === "up" || rawStatus === "operational") return "operational";
  return "unknown";
}
