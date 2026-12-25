// Run with `npm test` (node's own test runner; no dependencies).
import assert from "node:assert/strict";
import { test } from "node:test";
import type { IngestStatus } from "./api/types.ts";
import {
  formatBytes,
  formatUptime,
  CONNECTIVITY_GUIDE,
  INTAKE_SILENCE_MS,
  intakeVerdict,
  ISSUE_GUIDE,
  issueAction,
  ISSUE_LABELS,
  issueLabel,
  QUARANTINE_REASONS,
  quarantineReason,
  SEVERITY,
  signalQuality,
} from "./monitoring.ts";

const NOW = Date.parse("2026-12-25T12:00:00Z");

const ingest = (over: Partial<IngestStatus> = {}): IngestStatus => ({
  consumer: { enabled: true, subscribed: true, sessions: 1 },
  window_start: "2026-12-25T10:55:00Z",
  window_end: "2026-12-25T11:55:00Z",
  readings_in_window: 360,
  expected_in_window: 360,
  last_reading_received_at: "2026-12-25T11:59:30Z",
  last_device_contact_at: "2026-12-25T11:59:30Z",
  ...over,
});

test("data intake: receiving normally", () => {
  const v = intakeVerdict(ingest(), NOW);
  assert.equal(v.tone, "ok");
  assert.equal(v.percent, 100);
  // A few more than expected (a backlog arriving) is still 100 %, never more.
  assert.equal(intakeVerdict(ingest({ readings_in_window: 500 }), NOW).percent, 100);
  assert.equal(intakeVerdict(ingest({ readings_in_window: 324 }), NOW).tone, "ok"); // 90 %
});

test("data intake: some or most readings missing", () => {
  assert.equal(intakeVerdict(ingest({ readings_in_window: 323 }), NOW).tone, "warn"); // 89.7 %
  assert.equal(intakeVerdict(ingest({ readings_in_window: 180 }), NOW).tone, "warn"); // 50 %
  const most = intakeVerdict(ingest({ readings_in_window: 179 }), NOW);
  assert.equal(most.tone, "danger");
  assert.equal(most.percent, 49); // shown rounded down, so it never looks better than it is
});

test("data intake: the consumer comes first", () => {
  const off = intakeVerdict(ingest({ consumer: { enabled: false, subscribed: false, sessions: 0 } }), NOW);
  assert.equal(off.tone, "warn");
  const down = intakeVerdict(ingest({ consumer: { enabled: true, subscribed: false, sessions: 4 } }), NOW);
  assert.equal(down.tone, "danger");
  assert.match(down.title, /broker/);
});

test("data intake: silence is an outage even when the hour looked fine", () => {
  const old = new Date(NOW - INTAKE_SILENCE_MS - 1000).toISOString();
  const v = intakeVerdict(ingest({ last_reading_received_at: old }), NOW);
  assert.equal(v.tone, "danger");
  assert.match(v.title, /No data/);
  assert.equal(intakeVerdict(ingest({ last_reading_received_at: null }), NOW).tone, "danger");
  const recent = new Date(NOW - INTAKE_SILENCE_MS + 1000).toISOString();
  assert.equal(intakeVerdict(ingest({ last_reading_received_at: recent }), NOW).tone, "ok");
});

test("data intake: nothing expected", () => {
  const v = intakeVerdict(ingest({ expected_in_window: 0, readings_in_window: 0, last_reading_received_at: null }), NOW);
  assert.equal(v.tone, "neutral");
  assert.equal(v.percent, null);
});

test("signal quality", () => {
  assert.equal(signalQuality(-50).label, "Good");
  assert.equal(signalQuality(-67).label, "Good");
  assert.equal(signalQuality(-68).label, "Fair");
  assert.equal(signalQuality(-80).tone, "warn");
  assert.equal(signalQuality(-81).tone, "danger");
  assert.equal(signalQuality(null).label, "—");
});

test("formatting", () => {
  assert.equal(formatUptime(125), "2 min");
  assert.equal(formatUptime(3720), "1 h 2 min");
  assert.equal(formatUptime(90_061), "1 d 1 h");
  assert.equal(formatUptime(null), "—");
  assert.equal(formatBytes(900), "900 B");
  assert.equal(formatBytes(150_000), "146 KB");
  assert.equal(formatBytes(undefined), "—");
});

test("every issue code and quarantine reason of the server has a label", () => {
  // The codes in enervtek-core services/monitoring.py and services/quarantine.py.
  for (const code of [
    "offline", "late", "never_seen", "no_meters", "upload_backlog", "weak_signal", "low_memory",
    "meters_failing", "frequent_restarts", "update_failed", "updating", "update_pending",
    "quarantined_data",
  ]) {
    assert.ok(ISSUE_LABELS[code], code);
  }
  for (const reason of [
    "unknown_slave_id", "timestamp_in_future", "timestamp_too_old", "missing_required",
    "not_applicable_to_single_phase", "unknown_device", "device_pending", "device_disabled",
    "payload_too_large", "invalid_payload", "batch_too_large", "internal_error",
  ]) {
    assert.ok(QUARANTINE_REASONS[reason], reason);
  }
  // Unknown ones (a newer server) still read well.
  assert.equal(issueLabel("new_thing"), "new thing");
  assert.equal(quarantineReason("new_reason").label, "new reason");
});

test("every flag is explained, with what to do", () => {
  for (const [code, help] of Object.entries(ISSUE_GUIDE)) {
    assert.ok(help.label && help.meaning.length > 30 && help.action.length > 5, code);
    assert.match(help.severity, /^(Critical|Warning|Info)/, code);
    assert.equal(issueAction(code), help.action);
  }
  for (const state of ["online", "late", "offline", "never"] as const) {
    assert.ok(CONNECTIVITY_GUIDE[state].meaning, state);
  }
  for (const s of ["critical", "warning", "info"] as const) assert.ok(SEVERITY[s].meaning, s);
  assert.equal(issueAction("new_thing"), "");
});
