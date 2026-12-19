import assert from "node:assert/strict";
import test from "node:test";
import { SERVICES } from "../assets/js/config.js";
import {
  classifyIssue,
  issueActiveOnDate,
  issueAffectsService,
  parseIssueMetadata,
  parseSimpleYaml,
  resolveServiceState,
} from "../assets/js/parsers.js";

test("parseSimpleYaml handles URLs, timestamps, quotes, and comments", () => {
  const input = `
# Upptime generated file
url: https://api.deepsia.my.id/health
status: "up"
code: '200'
responseTime: 900
lastUpdated: 2026-12-08T08:51:52.363Z
emptyKey:
`;
  const parsed = parseSimpleYaml(input);
  assert.equal(parsed.url, "https://api.deepsia.my.id/health");
  assert.equal(parsed.status, "up");
  assert.equal(parsed.code, "200");
  assert.equal(parsed.responseTime, "900");
  assert.equal(parsed.lastUpdated, "2026-12-08T08:51:52.363Z");
  assert.equal(parsed.emptyKey, undefined);
});

test("classifyIssue distinguishes maintenance, incidents, and unrelated issues", () => {
  assert.equal(
    classifyIssue({ labels: [{ name: "maintenance" }], title: "DB upgrade" }),
    "maintenance"
  );
  assert.equal(
    classifyIssue({ labels: [], title: "Scheduled Maintenance Window" }),
    "maintenance"
  );
  assert.equal(
    classifyIssue({ labels: [{ name: "status" }], title: "API is down" }),
    "down"
  );
  assert.equal(
    classifyIssue({ labels: [{ name: "enhancement" }], title: "Dark mode tweak" }),
    null
  );
});

test("parseIssueMetadata extracts HTML comments and strips markdown noise", () => {
  const issue = {
    body: [
      "<!-- affected: api, console -->",
      "<!-- start: 2026-12-20T01:00:00Z -->",
      "<!-- end: 2026-12-20T02:00:00Z -->",
      "**Planned upgrade** for database.",
    ].join("\n"),
  };

  const meta = parseIssueMetadata(issue);
  assert.deepEqual(meta.affected, ["api", "console"]);
  assert.equal(meta.start, "2026-12-20T01:00:00Z");
  assert.equal(meta.end, "2026-12-20T02:00:00Z");
  assert.equal(meta.cleanBody, "Planned upgrade for database.");
});

test("issueAffectsService respects metadata, labels, and aliases", () => {
  const api = SERVICES.find((s) => s.slug === "api");
  const chat = SERVICES.find((s) => s.slug === "chat");
  const consoleSvc = SERVICES.find((s) => s.slug === "console");

  const byMeta = {
    title: "Maintenance",
    labels: [{ name: "maintenance" }],
    body: "<!-- affected: console -->",
  };
  assert.equal(issueAffectsService(byMeta, consoleSvc, SERVICES), true);
  assert.equal(issueAffectsService(byMeta, api, SERVICES), false);

  const byAll = {
    title: "Network upgrade",
    labels: [{ name: "maintenance" }],
    body: "<!-- affected: all -->",
  };
  assert.equal(issueAffectsService(byAll, api, SERVICES), true);
  assert.equal(issueAffectsService(byAll, chat, SERVICES), true);
  assert.equal(issueAffectsService(byAll, consoleSvc, SERVICES), true);

  const byAlias = {
    title: "Benthos latency spike",
    labels: [{ name: "incident" }],
    body: "",
  };
  assert.equal(issueAffectsService(byAlias, chat, SERVICES), true);
  assert.equal(issueAffectsService(byAlias, api, SERVICES), false);
});

test("issueActiveOnDate prefers metadata start/end over created_at", () => {
  const issue = {
    state: "open",
    created_at: "2026-12-10T00:00:00Z",
    closed_at: null,
    body: "<!-- start: 2026-12-18T01:00:00Z --><!-- end: 2026-12-19T02:00:00Z -->",
  };
  assert.equal(issueActiveOnDate(issue, "2026-12-12", "2026-12-19"), false);
  assert.equal(issueActiveOnDate(issue, "2026-12-18", "2026-12-19"), true);
  assert.equal(issueActiveOnDate(issue, "2026-12-19", "2026-12-19"), true);
});

test("resolveServiceState returns unknown instead of false green", () => {
  assert.equal(
    resolveServiceState({ yamlData: null, summaryItem: null, isMaintenance: false }),
    "unknown"
  );
  assert.equal(
    resolveServiceState({ yamlData: null, summaryItem: null, isMaintenance: true }),
    "maintenance"
  );
  assert.equal(
    resolveServiceState({
      yamlData: { status: "up" },
      summaryItem: null,
      isMaintenance: false,
    }),
    "operational"
  );
  assert.equal(
    resolveServiceState({
      yamlData: { status: "down" },
      summaryItem: { status: "up" },
      isMaintenance: false,
    }),
    "down"
  );
});
