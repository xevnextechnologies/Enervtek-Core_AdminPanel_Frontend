/**
 * Over-the-air firmware updates: what a gateway's firmware state means, and which releases
 * it can be given. The rules mirror enervtek-core (services/firmware.py) and the firmware
 * (lib/enervtek_gateway/src/enervtek/ota.h); enervtek-core checks every target itself.
 *
 * No runtime imports: tested on its own with `npm test` (node --test).
 */

import type { Device, FirmwareRelease, OtaState } from "./api/types";

export type Tone = "neutral" | "ok" | "warn" | "danger" | "info" | "brand";

/** The two firmware builds. Wi-Fi and Ethernet gateways need different images. */
export const BOARDS: Record<string, string> = {
  esp32dev: "Wi-Fi",
  "esp32dev-w5500": "Ethernet (W5500)",
};

export function boardLabel(board: string | null | undefined): string {
  if (!board) return "Unknown";
  return BOARDS[board] ?? board;
}

// --- Versions ------------------------------------------------------------------------------

const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.]+))?$/;

function comparePrerelease(a: string | undefined, b: string | undefined): number {
  if (a === b) return 0;
  if (a === undefined) return 1; // 1.2.0 is newer than 1.2.0-rc.1
  if (b === undefined) return -1;
  const x = a.split(".");
  const y = b.split(".");
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] === undefined) return -1;
    if (y[i] === undefined) return 1;
    const nx = /^\d+$/.test(x[i]) ? Number(x[i]) : null;
    const ny = /^\d+$/.test(y[i]) ? Number(y[i]) : null;
    if (nx !== null && ny !== null) {
      if (nx !== ny) return nx < ny ? -1 : 1;
    } else if (nx !== null) {
      return -1; // numbers sort before words
    } else if (ny !== null) {
      return 1;
    } else if (x[i] !== y[i]) {
      return x[i] < y[i] ? -1 : 1;
    }
  }
  return 0;
}

/** -1, 0 or 1, like semantic versioning ("1.10.0" > "1.9.2", "1.2.0" > "1.2.0-rc.1"). */
export function compareVersions(a: string, b: string): number {
  const x = VERSION.exec(a);
  const y = VERSION.exec(b);
  if (!x || !y) return a === b ? 0 : a < b ? -1 : 1;
  for (let i = 1; i <= 3; i++) {
    const d = Number(x[i]) - Number(y[i]);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return comparePrerelease(x[4], y[4]);
}

// --- What the gateway reports ----------------------------------------------------------------

export const OTA_STATE_INFO: Record<OtaState, { label: string; tone: Tone; text: string }> = {
  idle: { label: "Idle", tone: "neutral", text: "Nothing to do." },
  waiting: {
    label: "Preparing",
    tone: "info",
    text: "A new version is wanted: it uploads its buffered readings first, or waits to retry.",
  },
  downloading: {
    label: "Downloading",
    tone: "info",
    text: "Downloading the new version while it keeps reading its meters.",
  },
  installed: {
    label: "Installed",
    tone: "info",
    text: "Written and checked; restarting into the new version.",
  },
  trial: {
    label: "On trial",
    tone: "info",
    text: "Running the new version on trial. It keeps it once a batch of readings is confirmed (within 10 minutes), otherwise it switches back.",
  },
  ok: { label: "Up to date", tone: "ok", text: "Running its target version." },
  failed: {
    label: "Failed",
    tone: "danger",
    text: "Couldn't be downloaded, checked or installed. The old version keeps running. It isn't tried again until you retry.",
  },
  rolled_back: {
    label: "Rolled back",
    tone: "danger",
    text: "Installed, but it didn't work (crashed, hung or wasn't online within 10 minutes): back on the previous version. It isn't tried again until you retry.",
  },
};

export type UpdateKind =
  | "no_ota" // firmware without over-the-air updates: one USB flash needed
  | "unmanaged" // no target: the gateway keeps what it runs
  | "up_to_date"
  | "pending" // target set, the gateway hasn't started yet
  | "in_progress"
  | "failed";

export interface UpdateStatus {
  kind: UpdateKind;
  label: string;
  tone: Tone;
  text: string;
}

const NO_OTA_TEXT =
  "This gateway runs firmware without over-the-air updates. Flash version 1.1.0 or newer over USB once; after that, updates come over the network.";
const NO_TARGET_TEXT = "No target version: the gateway keeps running what it has.";

type FirmwareFields = Pick<Device, "board" | "firmware_version" | "firmware_target" | "ota_status">;

const BUSY: ReadonlySet<OtaState> = new Set(["waiting", "downloading", "installed", "trial"]);

/** One summary of a gateway's firmware, for badges and the device page. */
export function updateStatus(d: FirmwareFields): UpdateStatus {
  const state = d.ota_status?.state;
  if (!d.board) {
    return {
      kind: "no_ota",
      label: "No OTA",
      tone: "neutral",
      text: NO_OTA_TEXT,
    };
  }
  if (!d.firmware_target) {
    return {
      kind: "unmanaged",
      label: "No target",
      tone: "neutral",
      text: NO_TARGET_TEXT,
    };
  }
  if (state === "failed" || state === "rolled_back") {
    return { kind: "failed", ...OTA_STATE_INFO[state] };
  }
  if (state && BUSY.has(state)) {
    return { kind: "in_progress", ...OTA_STATE_INFO[state] };
  }
  if (d.firmware_version === d.firmware_target) {
    return { kind: "up_to_date", ...OTA_STATE_INFO.ok };
  }
  return {
    kind: "pending",
    label: "Waiting",
    tone: "warn",
    text: `Should update to ${d.firmware_target}. The gateway learns about it with its next upload (at the latest within an hour), if it is online.`,
  };
}

/** Every update badge and what it means, in the order an update goes through them. */
export const UPDATE_GUIDE: { label: string; tone: Tone; meaning: string }[] = [
  { label: "No OTA", tone: "neutral", meaning: NO_OTA_TEXT },
  { label: "No target", tone: "neutral", meaning: NO_TARGET_TEXT },
  {
    label: "Waiting",
    tone: "warn",
    meaning:
      "A target version is set, but the gateway hasn't started on it yet. It learns about it with its next upload (at the latest within an hour), once it is online.",
  },
  ...(["waiting", "downloading", "installed", "trial", "ok", "failed", "rolled_back"] as const).map((state) => ({
    label: OTA_STATE_INFO[state].label,
    tone: OTA_STATE_INFO[state].tone,
    meaning: OTA_STATE_INFO[state].text,
  })),
];

// --- Assigning a release -----------------------------------------------------------------------

/**
 * Why a release can't be a gateway's target (null: it can). The same rules as enervtek-core:
 * the gateway must report its board, and the release must be for that board and not retired.
 */
export function cannotAssign(
  device: Pick<Device, "board">,
  release: Pick<FirmwareRelease, "board" | "retired_at">,
): string | null {
  if (!device.board) return "This gateway can't update over the air yet.";
  if (release.board !== device.board) return `This release is for ${boardLabel(release.board)} gateways.`;
  if (release.retired_at) return "This release is retired.";
  return null;
}

export type Direction = "upgrade" | "reinstall" | "downgrade" | "unknown";

/** Whether moving from what a gateway runs to `version` goes forward or back. */
export function direction(running: string | null | undefined, version: string): Direction {
  if (!running) return "unknown";
  const c = compareVersions(version, running);
  return c > 0 ? "upgrade" : c < 0 ? "downgrade" : "reinstall";
}

/** Releases grouped by version, newest version first; each version lists its boards. */
export function groupReleases(releases: readonly FirmwareRelease[]): { version: string; releases: FirmwareRelease[] }[] {
  const byVersion = new Map<string, FirmwareRelease[]>();
  for (const r of releases) {
    const list = byVersion.get(r.version) ?? [];
    list.push(r);
    byVersion.set(r.version, list);
  }
  return [...byVersion.entries()]
    .sort(([a], [b]) => compareVersions(b, a))
    .map(([version, list]) => ({
      version,
      releases: [...list].sort((a, b) => a.board.localeCompare(b.board)),
    }));
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
