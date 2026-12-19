import { fetchGitHubJson, fetchWithFallback } from "./api.js";
import {
  ISSUES_API,
  REFRESH_INTERVAL_MS,
  RUNS_API,
  SERVICES,
} from "./config.js";
import { formatRelativeTime, isTelemetryStale } from "./formatters.js";
import {
  classifyIssue,
  issueAffectsService,
  parseSimpleYaml,
  resolveServiceState,
} from "./parsers.js";
import {
  getMaxWindowOffset,
  hidePopover,
  renderIncidents,
  renderServiceBars,
  renderServiceSkeletons,
  setOverview,
  setRefreshBusy,
  updateRangeControls,
  updateServiceRow,
} from "./ui.js";

let windowOffset = 0;
let cachedServicesState = [];
let cachedIssues = [];
let isLoading = false;
let refreshTimer = null;

function rerenderAllBars() {
  const maxOffset = getMaxWindowOffset(cachedServicesState);
  windowOffset = Math.max(0, Math.min(windowOffset, maxOffset));
  updateRangeControls(windowOffset, maxOffset);
  hidePopover();
  for (const svcState of cachedServicesState) {
    renderServiceBars(svcState, cachedIssues, windowOffset);
  }
}

async function loadStatus({ force = false } = {}) {
  if (isLoading) return;
  isLoading = true;
  setRefreshBusy(true);

  try {
    const [summary, issues, runData, ...historyDocs] = await Promise.all([
      fetchWithFallback("history/summary.json", "json"),
      fetchGitHubJson(ISSUES_API, "deepsia-status:issues", {
        fallback: [],
        force,
      }),
      fetchGitHubJson(RUNS_API, "deepsia-status:runs", {
        fallback: null,
        force,
      }),
      ...SERVICES.map((s) => fetchWithFallback(`history/${s.slug}.yml`, "text")),
    ]);

    const latestRun = runData?.workflow_runs?.[0]?.updated_at || null;
    cachedIssues = Array.isArray(issues) ? issues : [];

    const openMaintenanceIssues = cachedIssues.filter(
      (i) =>
        !i.pull_request &&
        i.state === "open" &&
        classifyIssue(i) === "maintenance"
    );

    let latestTimestamp = latestRun;
    let hasDown = false;
    let hasDegraded = false;
    let hasMaintenance = openMaintenanceIssues.length > 0;
    let hasUnknown = false;
    let loadedCount = 0;

    cachedServicesState = [];

    SERVICES.forEach((service, idx) => {
      const summaryItem = Array.isArray(summary)
        ? summary.find((item) => item.slug === service.slug)
        : null;
      const yamlData = historyDocs[idx] ? parseSimpleYaml(historyDocs[idx]) : null;
      const hasTelemetry = Boolean(yamlData?.status || summaryItem?.status);
      if (hasTelemetry) loadedCount += 1;

      const isMaintenance = openMaintenanceIssues.some((issue) =>
        issueAffectsService(issue, service, SERVICES)
      );

      const state = resolveServiceState({ yamlData, summaryItem, isMaintenance });
      if (state === "down") hasDown = true;
      else if (state === "degraded") hasDegraded = true;
      else if (state === "maintenance") hasMaintenance = true;
      else if (state === "unknown") hasUnknown = true;

      const latencyMs = yamlData?.responseTime ?? summaryItem?.time;
      const latencyText =
        latencyMs !== undefined && latencyMs !== null ? `${latencyMs} ms` : "—";
      const uptimeText = summaryItem?.uptimeMonth || summaryItem?.uptime || null;

      const startDateKey =
        yamlData?.startTime?.slice(0, 10) ||
        yamlData?.lastUpdated?.slice(0, 10) ||
        null;

      if (yamlData?.lastUpdated) {
        if (!latestTimestamp || yamlData.lastUpdated > latestTimestamp) {
          latestTimestamp = yamlData.lastUpdated;
        }
      }

      updateServiceRow(service.slug, state, uptimeText, latencyText);
      cachedServicesState.push({
        service,
        startDateKey,
        dailyMinutesDown: summaryItem?.dailyMinutesDown || {},
        currentState: state,
      });
    });

    rerenderAllBars();
    renderIncidents(cachedIssues);

    const stale = loadedCount > 0 && isTelemetryStale(latestTimestamp);
    const meta = latestTimestamp
      ? formatRelativeTime(latestTimestamp)
      : "Telemetry source unavailable";

    if (loadedCount === 0) {
      setOverview(
        "unknown",
        "Unable to Load Status",
        "Check your connection or try again shortly"
      );
    } else if (hasDown) {
      setOverview("down", "Service Disruption Detected", meta, { stale });
    } else if (hasMaintenance) {
      setOverview("maintenance", "Scheduled Maintenance in Progress", meta, { stale });
    } else if (hasDegraded) {
      setOverview("degraded", "Partial Service Degradation", meta, { stale });
    } else if (hasUnknown) {
      setOverview("unknown", "Partial Status Unavailable", meta, { stale });
    } else {
      setOverview("operational", "All Systems Operational", meta, { stale });
    }
  } finally {
    isLoading = false;
    setRefreshBusy(false);
  }
}

function startAutoRefresh() {
  stopAutoRefresh();
  refreshTimer = setInterval(() => {
    if (!document.hidden) loadStatus();
  }, REFRESH_INTERVAL_MS);
}

function stopAutoRefresh() {
  if (refreshTimer) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
}

function bindEvents() {
  document.getElementById("range-prev")?.addEventListener("click", () => {
    const maxOffset = getMaxWindowOffset(cachedServicesState);
    if (windowOffset < maxOffset) {
      windowOffset += 1;
      rerenderAllBars();
    }
  });

  document.getElementById("range-next")?.addEventListener("click", () => {
    if (windowOffset > 0) {
      windowOffset -= 1;
      rerenderAllBars();
    }
  });

  document.getElementById("refresh-btn")?.addEventListener("click", () => {
    loadStatus({ force: true });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") hidePopover();
  });

  document.addEventListener("click", () => {
    hidePopover();
  });

  window.addEventListener("scroll", hidePopover, { passive: true });
  window.addEventListener("resize", hidePopover, { passive: true });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopAutoRefresh();
    } else {
      loadStatus();
      startAutoRefresh();
    }
  });
}

function initStatusPage() {
  renderServiceSkeletons(SERVICES);
  bindEvents();
  loadStatus();
  startAutoRefresh();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initStatusPage);
} else {
  initStatusPage();
}
