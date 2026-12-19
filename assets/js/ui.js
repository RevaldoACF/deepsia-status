import { HISTORY_DAYS, SERVICES } from "./config.js";
import {
  formatDuration,
  formatMonthYear,
  formatShortDate,
  toUtcDateKey,
} from "./formatters.js";
import {
  classifyIssue,
  issueActiveOnDate,
  issueAffectsService,
  parseIssueMetadata,
} from "./parsers.js";

const STATE_LABELS = {
  operational: "Operational",
  maintenance: "Maintenance",
  degraded: "Degraded",
  down: "Down",
  unknown: "Unavailable",
  loading: "Checking",
};

let activePopoverTrigger = null;

function createServiceRow(service) {
  const li = document.createElement("li");
  li.className = "service-row";
  li.dataset.slug = service.slug;

  const head = document.createElement("div");
  head.className = "service-head";

  const info = document.createElement("div");
  info.className = "service-info";

  const nameEl = document.createElement("span");
  nameEl.className = "service-name";
  nameEl.textContent = service.name;

  const hostEl = document.createElement("a");
  hostEl.className = "service-host";
  hostEl.href = service.url;
  hostEl.target = "_blank";
  hostEl.rel = "noopener noreferrer";
  hostEl.textContent = service.host;

  info.append(nameEl, hostEl);

  const metrics = document.createElement("div");
  metrics.className = "service-metrics";

  const latency = document.createElement("span");
  latency.className = "metric-latency";
  latency.dataset.latency = "";
  latency.textContent = "—";

  const pill = document.createElement("span");
  pill.className = "status-pill";
  pill.dataset.state = "loading";

  const pillIcon = document.createElement("span");
  pillIcon.className = "pill-icon";
  pillIcon.setAttribute("aria-hidden", "true");

  const pillText = document.createElement("span");
  pillText.className = "pill-text";
  pillText.textContent = STATE_LABELS.loading;

  pill.append(pillIcon, pillText);
  metrics.append(latency, pill);
  head.append(info, metrics);

  const track = document.createElement("div");
  track.className = "uptime-track";

  const bars = document.createElement("div");
  bars.className = "uptime-bars";
  bars.dataset.bars = "";
  bars.setAttribute("role", "list");
  bars.setAttribute("aria-label", `${service.name} ${HISTORY_DAYS}-day uptime history`);

  const legend = document.createElement("div");
  legend.className = "uptime-legend";

  const legendStart = document.createElement("span");
  legendStart.dataset.legendStart = "";
  legendStart.textContent = `${HISTORY_DAYS} days ago`;

  const uptime = document.createElement("span");
  uptime.className = "metric-uptime";
  uptime.dataset.uptime = "";
  uptime.textContent = "—";

  const legendEnd = document.createElement("span");
  legendEnd.dataset.legendEnd = "";
  legendEnd.textContent = "Today";

  legend.append(legendStart, uptime, legendEnd);
  track.append(bars, legend);
  li.append(head, track);

  return li;
}

export function renderServiceSkeletons(services = SERVICES) {
  const list = document.getElementById("services-list");
  if (!list) return;
  list.innerHTML = "";
  for (const svc of services) {
    list.appendChild(createServiceRow(svc));
  }
}

export function getWindowDates(offsetWindows) {
  const now = new Date();
  const endOffsetDays = offsetWindows * HISTORY_DAYS;
  const endDate = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - endOffsetDays
    )
  );
  const startDate = new Date(
    Date.UTC(
      endDate.getUTCFullYear(),
      endDate.getUTCMonth(),
      endDate.getUTCDate() - (HISTORY_DAYS - 1)
    )
  );
  return { startDate, endDate };
}

export function getMaxWindowOffset(servicesState) {
  const earliestKeys = servicesState
    .map((s) => s.startDateKey)
    .filter(Boolean)
    .sort();
  if (earliestKeys.length === 0) return 0;

  const [y, m, d] = earliestKeys[0].split("-").map(Number);
  const earliestMs = Date.UTC(y, m - 1, d);
  const now = new Date();
  const todayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const daysSpan = Math.max(0, Math.floor((todayMs - earliestMs) / 86400000));
  return Math.floor(daysSpan / HISTORY_DAYS);
}

export function updateRangeControls(windowOffset, maxOffset) {
  const { startDate, endDate } = getWindowDates(windowOffset);
  const rangeLabel = document.getElementById("range-label");
  const prevBtn = document.getElementById("range-prev");
  const nextBtn = document.getElementById("range-next");

  if (rangeLabel) {
    rangeLabel.textContent = `${formatMonthYear(startDate)} – ${formatMonthYear(endDate)}`;
  }
  if (prevBtn) {
    prevBtn.disabled = windowOffset >= maxOffset;
  }
  if (nextBtn) {
    nextBtn.disabled = windowOffset <= 0;
  }
}

export function showPopover(target, info) {
  const popover = document.getElementById("bar-popover");
  const dateEl = document.getElementById("popover-date");
  const boxEl = document.getElementById("popover-status-box");
  const statusEl = document.getElementById("popover-status-text");
  const durationEl = document.getElementById("popover-duration");
  const relatedWrap = document.getElementById("popover-related");
  const relatedList = document.getElementById("popover-related-list");

  if (!popover || !dateEl || !boxEl || !statusEl || !durationEl) return;

  if (activePopoverTrigger && activePopoverTrigger !== target) {
    activePopoverTrigger.removeAttribute("aria-describedby");
  }
  activePopoverTrigger = target;
  target.setAttribute("aria-describedby", "bar-popover");

  dateEl.textContent = info.labelDate;
  boxEl.dataset.state = info.barState;
  statusEl.textContent = info.statusLabel;
  durationEl.textContent = info.durationText || "";

  if (relatedWrap && relatedList) {
    relatedList.innerHTML = "";
    if (info.relatedTitles.length > 0) {
      for (const title of info.relatedTitles) {
        const li = document.createElement("li");
        li.textContent = title;
        relatedList.appendChild(li);
      }
      relatedWrap.hidden = false;
    } else {
      relatedWrap.hidden = true;
    }
  }

  popover.hidden = false;

  const rect = target.getBoundingClientRect();
  const popRect = popover.getBoundingClientRect();
  const margin = 12;
  const centerX = rect.left + rect.width / 2;
  const clampedLeft = Math.max(
    margin,
    Math.min(centerX - popRect.width / 2, window.innerWidth - popRect.width - margin)
  );
  const arrowX = Math.max(16, Math.min(centerX - clampedLeft, popRect.width - 16));

  // Flip above the bar when there's not enough room below
  const fitsBelow = rect.bottom + 10 + popRect.height <= window.innerHeight - margin;
  const top = fitsBelow
    ? rect.bottom + 10
    : Math.max(margin, rect.top - popRect.height - 10);

  popover.dataset.placement = fitsBelow ? "bottom" : "top";
  popover.style.left = `${clampedLeft}px`;
  popover.style.top = `${top}px`;
  popover.style.setProperty("--arrow-x", `${arrowX}px`);
}

export function hidePopover() {
  const popover = document.getElementById("bar-popover");
  if (popover) popover.hidden = true;
  if (activePopoverTrigger) {
    activePopoverTrigger.removeAttribute("aria-describedby");
    activePopoverTrigger = null;
  }
}

export function getActivePopoverTrigger() {
  return activePopoverTrigger;
}

export function renderServiceBars(svcState, issues, windowOffset) {
  const row = document.querySelector(`.service-row[data-slug="${svcState.service.slug}"]`);
  const container = row?.querySelector("[data-bars]");
  const legendStart = row?.querySelector("[data-legend-start]");
  const legendEnd = row?.querySelector("[data-legend-end]");
  if (!container) return;

  container.innerHTML = "";
  const { startDate, endDate } = getWindowDates(windowOffset);
  const todayKey = toUtcDateKey(new Date());

  if (legendStart) {
    legendStart.textContent =
      windowOffset === 0
        ? `${HISTORY_DAYS} days ago`
        : formatShortDate(toUtcDateKey(startDate));
  }
  if (legendEnd) {
    legendEnd.textContent =
      windowOffset === 0 ? "Today" : formatShortDate(toUtcDateKey(endDate));
  }

  const serviceIssues = (issues || []).filter(
    (i) =>
      !i.pull_request &&
      classifyIssue(i) !== null &&
      issueAffectsService(i, svcState.service, SERVICES)
  );

  for (let i = 0; i < HISTORY_DAYS; i++) {
    const d = new Date(
      Date.UTC(
        startDate.getUTCFullYear(),
        startDate.getUTCMonth(),
        startDate.getUTCDate() + i
      )
    );
    const dateKey = toUtcDateKey(d);
    const labelDate = formatShortDate(dateKey);

    let barState = "none";
    let statusLabel = "No data";
    let durationText = "";
    let relatedTitles = [];

    if (svcState.startDateKey && dateKey >= svcState.startDateKey) {
      const minutesDown = Number(svcState.dailyMinutesDown?.[dateKey] || 0);
      const dayIssues = serviceIssues.filter((issue) =>
        issueActiveOnDate(issue, dateKey, todayKey)
      );
      relatedTitles = dayIssues.map((issue) => issue.title);
      const hasMaint = dayIssues.some(
        (issue) => classifyIssue(issue) === "maintenance"
      );

      if (dateKey === todayKey && svcState.currentState === "down") {
        barState = "down";
        statusLabel = "Major outage";
        durationText = formatDuration(minutesDown);
      } else if (dateKey === todayKey && svcState.currentState === "maintenance") {
        barState = "maintenance";
        statusLabel = "Maintenance";
      } else if (minutesDown >= 30) {
        barState = "down";
        statusLabel = "Major outage";
        durationText = formatDuration(minutesDown);
      } else if (minutesDown > 0) {
        barState = "degraded";
        statusLabel = "Partial outage";
        durationText = formatDuration(minutesDown);
      } else if (hasMaint) {
        barState = "maintenance";
        statusLabel = "Maintenance";
      } else if (svcState.currentState === "unknown" && dateKey === todayKey) {
        barState = "none";
        statusLabel = "Telemetry unavailable";
      } else {
        barState = "operational";
        statusLabel = "Operational";
      }
    }

    const bar = document.createElement("button");
    bar.type = "button";
    bar.className = "uptime-bar";
    bar.dataset.state = barState;
    bar.setAttribute("role", "listitem");
    bar.setAttribute(
      "aria-label",
      `${labelDate}: ${statusLabel}${durationText ? ` (${durationText})` : ""}`
    );

    const info = { labelDate, barState, statusLabel, durationText, relatedTitles };
    bar.addEventListener("mouseenter", () => showPopover(bar, info));
    bar.addEventListener("mouseleave", hidePopover);
    bar.addEventListener("focus", () => showPopover(bar, info));
    bar.addEventListener("blur", hidePopover);
    bar.addEventListener("click", (event) => {
      event.stopPropagation();
      if (activePopoverTrigger === bar && !document.getElementById("bar-popover")?.hidden) {
        hidePopover();
      } else {
        showPopover(bar, info);
      }
    });

    container.appendChild(bar);
  }
}

export function updateServiceRow(slug, state, uptimeText, latencyText) {
  const row = document.querySelector(`.service-row[data-slug="${slug}"]`);
  if (!row) return;

  const uptimeEl = row.querySelector("[data-uptime]");
  const latencyEl = row.querySelector("[data-latency]");
  const pillEl = row.querySelector(".status-pill");
  const pillText = row.querySelector(".pill-text");

  if (uptimeEl) {
    uptimeEl.textContent = uptimeText ? `${uptimeText} uptime` : "—";
  }
  if (latencyEl) {
    latencyEl.textContent = latencyText || "—";
  }
  if (pillEl) pillEl.dataset.state = state;
  if (pillText) pillText.textContent = STATE_LABELS[state] || STATE_LABELS.unknown;
}

export function renderIncidents(issues) {
  const section = document.getElementById("incidents-section");
  const list = document.getElementById("incidents-list");
  if (!section || !list) return;

  const relevant = (issues || [])
    .filter((issue) => !issue.pull_request && classifyIssue(issue) !== null)
    .slice(0, 5);

  if (relevant.length === 0) {
    section.hidden = true;
    return;
  }

  list.innerHTML = "";
  for (const issue of relevant) {
    const kind = classifyIssue(issue);
    const isOpen = issue.state === "open";
    const li = document.createElement("li");
    li.className = "incident-card";
    li.dataset.kind = isOpen ? kind : "resolved";

    const header = document.createElement("div");
    header.className = "incident-header";

    const titleEl = document.createElement("h3");
    titleEl.className = "incident-title";
    titleEl.textContent = issue.title;

    const badge = document.createElement("span");
    badge.className = "incident-badge";
    if (!isOpen) {
      badge.textContent = "Resolved";
    } else if (kind === "maintenance") {
      badge.textContent = "Maintenance";
    } else {
      badge.textContent = "Active";
    }

    header.append(titleEl, badge);
    li.append(header);

    const { start, end, cleanBody } = parseIssueMetadata(issue);
    if (cleanBody) {
      const desc = document.createElement("p");
      desc.className = "incident-body";
      desc.textContent = cleanBody;
      li.append(desc);
    }

    const time = document.createElement("time");
    time.className = "incident-date";
    time.dateTime = start || issue.created_at;
    if (start && end) {
      const startDate = new Date(start);
      const endDate = new Date(end);
      if (!Number.isNaN(startDate.getTime()) && !Number.isNaN(endDate.getTime())) {
        const startFmt = startDate.toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
        const endFmt = endDate.toLocaleTimeString(undefined, {
          hour: "2-digit",
          minute: "2-digit",
        });
        time.textContent = `${startFmt} – ${endFmt}`;
      } else {
        time.textContent = `${start} – ${end}`;
      }
    } else {
      time.textContent = new Date(issue.created_at).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }

    li.append(time);
    list.append(li);
  }

  section.hidden = false;
}

export function setOverview(state, title, meta, { stale = false } = {}) {
  const card = document.querySelector(".overview-card");
  const titleEl = document.getElementById("main-heading");
  const metaEl = document.getElementById("last-updated");
  const staleEl = document.getElementById("stale-badge");

  if (card) card.dataset.state = state;
  if (titleEl) titleEl.textContent = title;
  if (metaEl && meta) metaEl.textContent = meta;
  if (staleEl) staleEl.hidden = !stale;
}

export function setRefreshBusy(isBusy) {
  const btn = document.getElementById("refresh-btn");
  if (!btn) return;
  btn.disabled = isBusy;
  btn.dataset.loading = isBusy ? "true" : "false";
}
