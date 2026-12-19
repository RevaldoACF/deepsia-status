import assert from "node:assert/strict";
import test from "node:test";
import {
  formatDuration,
  formatRelativeTime,
  isTelemetryStale,
  toUtcDateKey,
} from "../assets/js/formatters.js";

test("formatDuration formats minutes cleanly", () => {
  assert.equal(formatDuration(0), "");
  assert.equal(formatDuration(5), "5m");
  assert.equal(formatDuration(60), "1h");
  assert.equal(formatDuration(125), "2h 5m");
});

test("formatRelativeTime returns deterministic strings", () => {
  const now = Date.parse("2026-12-19T00:00:00Z");
  assert.equal(formatRelativeTime("2026-12-18T23:59:30Z", now), "Updated just now");
  assert.equal(formatRelativeTime("2026-12-18T23:50:00Z", now), "Updated 10m ago");
  assert.equal(formatRelativeTime("2026-12-18T21:00:00Z", now), "Updated 3h ago");
  assert.equal(formatRelativeTime("2026-12-17T00:00:00Z", now), "Updated 2d ago");
  assert.equal(formatRelativeTime("not-a-date", now), "Recently");
});

test("isTelemetryStale flags telemetry older than threshold", () => {
  const now = Date.parse("2026-12-19T00:00:00Z");
  const threshold = 30 * 60 * 1000;
  assert.equal(isTelemetryStale("2026-12-18T23:45:00Z", now, threshold), false);
  assert.equal(isTelemetryStale("2026-12-18T23:20:00Z", now, threshold), true);
  assert.equal(isTelemetryStale(null, now, threshold), false);
});

test("toUtcDateKey returns YYYY-MM-DD", () => {
  assert.equal(toUtcDateKey(new Date("2026-12-19T18:30:00Z")), "2026-12-19");
});
