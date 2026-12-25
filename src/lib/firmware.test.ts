// Run with `npm test` (node's own test runner; no dependencies).
import assert from "node:assert/strict";
import { test } from "node:test";
import type { FirmwareRelease } from "./api/types.ts";
import {
  boardLabel,
  cannotAssign,
  compareVersions,
  direction,
  formatSize,
  groupReleases,
  UPDATE_GUIDE,
  updateStatus,
} from "./firmware.ts";

test("versions compare like semantic versions", () => {
  assert.equal(compareVersions("1.10.0", "1.9.9"), 1);
  assert.equal(compareVersions("1.2.0", "1.2.0"), 0);
  assert.equal(compareVersions("1.2.0", "1.2.1"), -1);
  assert.equal(compareVersions("2.0.0", "1.99.99"), 1);
  // A pre-release comes before its release, and pre-releases are ordered part by part.
  assert.equal(compareVersions("1.2.0-rc.1", "1.2.0"), -1);
  assert.equal(compareVersions("1.2.0", "1.2.0-rc.1"), 1);
  assert.equal(compareVersions("1.2.0-rc.2", "1.2.0-rc.10"), -1);
  assert.equal(compareVersions("1.2.0-alpha", "1.2.0-beta"), -1);
  assert.equal(compareVersions("1.2.0-rc", "1.2.0-rc.1"), -1);
  assert.equal(compareVersions("1.2.0-1", "1.2.0-alpha"), -1);
  // Anything else: plain text order, never a crash.
  assert.equal(compareVersions("dev", "dev"), 0);
  assert.equal(compareVersions("abc", "abd"), -1);
});

const device = (over: Partial<Parameters<typeof updateStatus>[0]> = {}) => ({
  board: "esp32dev",
  firmware_version: "1.1.0",
  firmware_target: null,
  ota_status: null,
  ...over,
});

test("update status of a gateway", () => {
  assert.equal(updateStatus(device({ board: null })).kind, "no_ota");
  assert.equal(updateStatus(device()).kind, "unmanaged");
  assert.equal(updateStatus(device({ firmware_target: "1.1.0" })).kind, "up_to_date");
  assert.equal(
    updateStatus(device({ firmware_target: "1.1.0", ota_status: { state: "ok" } })).kind,
    "up_to_date",
  );
  const waiting = updateStatus(device({ firmware_target: "1.2.0", ota_status: { state: "idle" } }));
  assert.equal(waiting.kind, "pending");
  assert.match(waiting.text, /1\.2\.0/);
  for (const state of ["waiting", "downloading", "installed"] as const) {
    assert.equal(updateStatus(device({ firmware_target: "1.2.0", ota_status: { state } })).kind, "in_progress");
  }
  // On trial the gateway already runs (and reports) the new version: still in progress.
  assert.equal(
    updateStatus(device({ firmware_version: "1.2.0", firmware_target: "1.2.0", ota_status: { state: "trial" } })).kind,
    "in_progress",
  );
  for (const state of ["failed", "rolled_back"] as const) {
    const s = updateStatus(device({ firmware_target: "1.2.0", ota_status: { state } }));
    assert.equal(s.kind, "failed");
    assert.equal(s.tone, "danger");
  }
  // A new target after a success: waiting again.
  assert.equal(
    updateStatus(device({ firmware_target: "1.3.0", ota_status: { state: "ok" } })).kind,
    "pending",
  );
});

const release = (over: Partial<FirmwareRelease> = {}): FirmwareRelease => ({
  id: "r",
  version: "1.2.0",
  board: "esp32dev",
  size: 1_200_000,
  sha256: "x",
  git_sha: null,
  created_at: "2026-12-01T00:00:00Z",
  retired_at: null,
  targeted_by: 0,
  running_on: 0,
  ...over,
});

test("which releases a gateway can be given", () => {
  assert.equal(cannotAssign({ board: "esp32dev" }, release()), null);
  assert.match(cannotAssign({ board: null }, release()) ?? "", /can't update/);
  assert.match(cannotAssign({ board: "esp32dev-w5500" }, release()) ?? "", /Wi-Fi/);
  assert.match(cannotAssign({ board: "esp32dev" }, release({ retired_at: "2026-12-02T00:00:00Z" })) ?? "", /retired/);
});

test("direction of a change", () => {
  assert.equal(direction("1.1.0", "1.2.0"), "upgrade");
  assert.equal(direction("1.2.0", "1.1.0"), "downgrade");
  assert.equal(direction("1.2.0", "1.2.0"), "reinstall");
  assert.equal(direction(null, "1.2.0"), "unknown");
});

test("releases grouped by version, newest first, boards sorted", () => {
  const groups = groupReleases([
    release({ id: "a", version: "1.9.0", board: "esp32dev-w5500" }),
    release({ id: "b", version: "1.10.0", board: "esp32dev" }),
    release({ id: "c", version: "1.9.0", board: "esp32dev" }),
    release({ id: "d", version: "1.10.0-rc.1", board: "esp32dev" }),
  ]);
  assert.deepEqual(
    groups.map((g) => [g.version, g.releases.map((r) => r.id)]),
    [
      ["1.10.0", ["b"]],
      ["1.10.0-rc.1", ["d"]],
      ["1.9.0", ["c", "a"]],
    ],
  );
  assert.deepEqual(groupReleases([]), []);
});

test("labels", () => {
  assert.equal(boardLabel("esp32dev"), "Wi-Fi");
  assert.equal(boardLabel("esp32dev-w5500"), "Ethernet (W5500)");
  assert.equal(boardLabel("esp32s3"), "esp32s3");
  assert.equal(boardLabel(null), "Unknown");
  assert.equal(formatSize(512), "512 B");
  assert.equal(formatSize(2048), "2 KB");
  assert.equal(formatSize(1_258_291), "1.20 MB");
});

test("the guide explains every update badge a gateway can show", () => {
  const labels = new Set(UPDATE_GUIDE.map((u) => u.label));
  const states = [undefined, "idle", "waiting", "downloading", "installed", "trial", "ok", "failed", "rolled_back"] as const;
  for (const board of [null, "esp32dev"]) {
    for (const target of [null, "1.1.0", "1.2.0"]) {
      for (const state of states) {
        const s = updateStatus(device({ board, firmware_target: target, ota_status: state ? { state } : null }));
        assert.ok(labels.has(s.label), `${s.label} is missing from the guide`);
      }
    }
  }
  for (const u of UPDATE_GUIDE) assert.ok(u.meaning.length > 20, u.label);
});
