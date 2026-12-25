/**
 * How the monitoring data is shown: labels, colours and the judgement of the data intake.
 * Which gateway has which issue is decided by enervtek-core (services/monitoring.py), so the
 * rules exist once; this file only presents them.
 *
 * No runtime imports: tested on its own with `npm test` (node --test).
 */

import type { IngestStatus, Severity } from "./api/types";

export type Tone = "neutral" | "ok" | "warn" | "danger" | "info" | "brand";

export const SEVERITY: Record<Severity, { label: string; tone: Tone; rank: number; meaning: string }> = {
  critical: {
    label: "Critical",
    tone: "danger",
    rank: 3,
    meaning: "Data is being lost or not collected right now. Act today.",
  },
  warning: {
    label: "Warning",
    tone: "warn",
    rank: 2,
    meaning: "Still working, but something is wrong or getting worse. Look at it soon.",
  },
  info: {
    label: "Info",
    tone: "info",
    rank: 1,
    meaning: "For your information; nothing is wrong.",
  },
};

export interface FlagHelp {
  label: string;
  /** What it means, in plain words, with the exact rule. */
  meaning: string;
  /** What to do about it. */
  action: string;
}

/**
 * Every issue flag enervtek-core can raise (services/monitoring.py): its short name, what it
 * means and what to do. Shown in the flag guide, in tooltips and under each issue.
 */
export const ISSUE_GUIDE: Record<string, FlagHelp & { severity: string }> = {
  offline: {
    label: "Offline",
    severity: "Critical",
    meaning:
      "The gateway hasn't sent anything for more than 6 upload intervals + 5 minutes (with the usual 60 s upload: 11 minutes). Readings are not reaching the server. Note: a gateway only sends when it has readings, so if every meter on it stops answering, it looks offline too.",
    action:
      "Check that the gateway has power and network (router, Wi-Fi password, cable). If it is powered and connected, check its meters' wiring. It keeps reading into its buffer while offline, so data is usually recovered once it reconnects.",
  },
  late: {
    label: "Late",
    severity: "Warning",
    meaning:
      "No data for more than 2 upload intervals + 1 minute (usually 3 minutes), but not yet offline. Often a short network drop or a slow connection.",
    action: "Usually fixes itself. If it stays late or keeps coming back, check the network quality at the site.",
  },
  never_seen: {
    label: "Not seen yet",
    severity: "Info",
    meaning: "The gateway is approved but hasn't sent any readings yet.",
    action: "Normal right after approval. If it stays like this, check that meters are linked and the gateway is online.",
  },
  no_meters: {
    label: "No meters",
    severity: "Info",
    meaning: "No active meter is linked to this gateway, so it has nothing to read or send.",
    action: "Link the factory's meters to it with their slave IDs (on the device page).",
  },
  upload_backlog: {
    label: "Upload backlog",
    severity: "Warning",
    meaning:
      "More readings are waiting in the gateway's memory than 3 uploads' worth (at least 50). It was offline for a while and is catching up, or its uploads are too slow to keep up.",
    action:
      "If it just came back online, wait: the number should fall. If it keeps growing, the connection is too slow or unstable. A full buffer loses the oldest readings.",
  },
  weak_signal: {
    label: "Weak signal",
    severity: "Warning",
    meaning: "The Wi-Fi signal is below −80 dBm. Uploads may fail or be slow. (−50 is excellent, −67 good, −75 fair.)",
    action: "Move the gateway or the access point closer, add a Wi-Fi extender, or use an Ethernet gateway.",
  },
  low_memory: {
    label: "Low memory",
    severity: "Warning",
    meaning: "The gateway has less than 32 KB of free memory. Secure (TLS) connections need memory, so uploads and updates may fail.",
    action: "Restarting the gateway frees memory. If it comes back, report it: it points to a firmware problem.",
  },
  meters_failing: {
    label: "Meters not answering",
    severity: "Warning, or Critical when no meter answers",
    meaning: "The gateway's last attempt to read one or more linked meters over RS-485 failed. Those meters' readings are missing.",
    action:
      "Check the meter's power, the RS-485 wiring (A/B swapped, loose screw), its slave ID and the bus settings (baud rate, parity) against the meter's panel.",
  },
  frequent_restarts: {
    label: "Frequent restarts",
    severity: "Warning",
    meaning: "The gateway restarted 3 or more times in the last 24 hours (seen from its uptime going back to zero). Power cuts, a weak power supply, or the firmware crashing.",
    action: "Check the power supply and whether the factory had power cuts. If the power is fine, report it.",
  },
  update_failed: {
    label: "Update failed",
    severity: "Warning",
    meaning:
      "The gateway couldn't install its target firmware version, or installed it and switched back because it didn't work. It still runs its previous version, so it keeps collecting data.",
    action: "Read the reason on the device page. Fix the cause (network, a bad release), then press Retry, or set another target.",
  },
  updating: {
    label: "Updating",
    severity: "Info",
    meaning: "The gateway is installing its new firmware version right now (preparing, downloading, installing or on its 10-minute trial).",
    action: "Nothing: it keeps reading meters meanwhile and switches back by itself if the new version doesn't work.",
  },
  update_pending: {
    label: "Update waiting",
    severity: "Info",
    meaning: "A new target version is set, but the gateway hasn't started on it yet.",
    action: "It picks it up with its next upload (at the latest within an hour). If it is offline, it starts once it is back.",
  },
  quarantined_data: {
    label: "Data in quarantine",
    severity: "Warning",
    meaning:
      "Some data from this gateway was refused or failed on the server (e.g. a slave ID with no meter linked). It isn't lost: it is kept in quarantine.",
    action: "See the reason on the Monitoring page or the device page, fix it (e.g. link the meter), then replay it on the server.",
  },
};

/** Short names of the issue codes, for chips and filters. */
export const ISSUE_LABELS: Record<string, string> = Object.fromEntries(
  Object.entries(ISSUE_GUIDE).map(([code, help]) => [code, help.label]),
);

export function issueLabel(code: string): string {
  return ISSUE_LABELS[code] ?? code.replaceAll("_", " ");
}

/** What to do about an issue ("" for codes this panel doesn't know yet). */
export function issueAction(code: string): string {
  return ISSUE_GUIDE[code]?.action ?? "";
}

/** The connection states of a gateway. */
export const CONNECTIVITY_GUIDE: Record<"online" | "late" | "offline" | "never", FlagHelp> = {
  online: {
    label: "Online",
    meaning: "Sent data within the last 2 upload intervals + 1 minute.",
    action: "Nothing.",
  },
  late: ISSUE_GUIDE.late,
  offline: ISSUE_GUIDE.offline,
  never: ISSUE_GUIDE.never_seen,
};

/** The values in the gateway table. */
export const VALUE_GUIDE: FlagHelp[] = [
  {
    label: "Signal",
    meaning: "Wi-Fi strength in dBm, closer to 0 is better: Good (−67 or better), Fair (to −75), Weak (to −80), Very weak (below −80). Empty for Ethernet gateways.",
    action: "Weak or very weak: see “Weak signal”.",
  },
  {
    label: "Memory",
    meaning: "Free memory on the gateway. Around 100-150 KB is normal; below 32 KB is a problem.",
    action: "See “Low memory”.",
  },
  {
    label: "Buffered",
    meaning: "Readings stored on the gateway that aren't uploaded yet. A few (one upload's worth) is normal.",
    action: "A large or growing number: see “Upload backlog”.",
  },
  {
    label: "Uptime / restarts",
    meaning: "How long since the gateway last started, and how many times it restarted in 24 hours.",
    action: "Many restarts: see “Frequent restarts”.",
  },
  {
    label: "Meters",
    meaning: "How many linked meters answered their last read, e.g. “2 / 3 ok”.",
    action: "Fewer than all: see “Meters not answering”.",
  },
];

/** Why data was quarantined (enervtek-core services/quarantine.py), and what to do about it. */
export const QUARANTINE_REASONS: Record<string, { label: string; fix: string }> = {
  unknown_slave_id: {
    label: "Unknown slave ID",
    fix: "A gateway reads a slave ID that has no meter linked. Link the meter, then replay.",
  },
  timestamp_in_future: {
    label: "Time in the future",
    fix: "The gateway's clock was wrong. Replay with a time shift once you know the offset.",
  },
  timestamp_too_old: {
    label: "Too old",
    fix: "Older than the backfill window: the gateway was offline too long.",
  },
  missing_required: {
    label: "Required value missing",
    fix: "A voltage or current value is missing: check the register map.",
  },
  not_applicable_to_single_phase: {
    label: "Three-phase value on a single-phase meter",
    fix: "Check the meter's phase type and its register map.",
  },
  unknown_device: {
    label: "Unknown device",
    fix: "Sent by a gateway the server doesn't know. Usually after a database reset.",
  },
  device_pending: {
    label: "Device not approved",
    fix: "Approve the gateway, then replay.",
  },
  device_disabled: {
    label: "Device disabled",
    fix: "Sent by a disabled gateway. Re-enable it if that was a mistake, then replay.",
  },
  payload_too_large: { label: "Message too large", fix: "A firmware problem: report it." },
  invalid_payload: { label: "Invalid message", fix: "A firmware problem: report it." },
  batch_too_large: { label: "Batch too large", fix: "A firmware or settings mismatch." },
  internal_error: {
    label: "Server error",
    fix: "The server failed on this data. Fix the bug, then replay.",
  },
};

export function quarantineReason(reason: string) {
  return QUARANTINE_REASONS[reason] ?? { label: reason.replaceAll("_", " "), fix: "" };
}

// --- Values ------------------------------------------------------------------------------------

/** Wi-Fi signal strength (Ethernet gateways report none). */
export function signalQuality(rssi: number | null | undefined): { label: string; tone: Tone } {
  if (rssi === null || rssi === undefined) return { label: "—", tone: "neutral" };
  if (rssi >= -67) return { label: "Good", tone: "ok" };
  if (rssi >= -75) return { label: "Fair", tone: "ok" };
  if (rssi >= -80) return { label: "Weak", tone: "warn" };
  return { label: "Very weak", tone: "danger" };
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return "—";
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}

/** 90061 -> "1 d 1 h", 3720 -> "1 h 2 min", 125 -> "2 min". */
export function formatUptime(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return "—";
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  return `${m} min`;
}

// --- Data intake -------------------------------------------------------------------------------

export interface IntakeVerdict {
  tone: Tone;
  title: string;
  detail: string;
  /** Readings stored / expected in the last hour, 0-100; null when nothing is expected. */
  percent: number | null;
}

/** Nothing stored for this long, while meters should be sending, is an outage. */
export const INTAKE_SILENCE_MS = 15 * 60_000;

/**
 * Whether the server is receiving and storing data. The deploy health check only says the
 * server and database run; this says whether data actually arrives.
 */
export function intakeVerdict(ingest: IngestStatus, now = Date.now()): IntakeVerdict {
  const { consumer, readings_in_window: got, expected_in_window: expected } = ingest;
  const percent = expected > 0 ? Math.min(100, Math.floor((got / expected) * 100)) : null;

  if (!consumer.enabled) {
    return {
      tone: "warn",
      title: "This server doesn't consume telemetry",
      detail: "MQTT_ENABLED is off on the server that answered, so it stores nothing itself.",
      percent,
    };
  }
  if (!consumer.subscribed) {
    return {
      tone: "danger",
      title: "Not connected to the broker",
      detail:
        "The server isn't receiving data. Gateways keep it in their buffers (and the broker queues it) until the connection is back.",
      percent,
    };
  }
  if (expected === 0) {
    return { tone: "neutral", title: "Connected", detail: "No active meters are expected to send.", percent };
  }
  const last = ingest.last_reading_received_at ? new Date(ingest.last_reading_received_at).getTime() : null;
  if (last === null || now - last > INTAKE_SILENCE_MS) {
    return {
      tone: "danger",
      title: "No data is being stored",
      detail: "Connected to the broker, but no readings were stored in the last 15 minutes. Check the gateways, then the server logs.",
      percent,
    };
  }
  const ratio = expected > 0 ? got / expected : 1;
  if (ratio < 0.5) {
    return {
      tone: "danger",
      title: "Most readings are missing",
      detail: `${percent}% of the expected readings arrived in the last hour. Offline gateways and failing meters lower this.`,
      percent,
    };
  }
  if (ratio < 0.9) {
    return {
      tone: "warn",
      title: "Some readings are missing",
      detail: `${percent}% of the expected readings arrived in the last hour. Offline gateways and failing meters lower this.`,
      percent,
    };
  }
  return { tone: "ok", title: "Receiving normally", detail: `${percent}% of the expected readings arrived in the last hour.`, percent };
}
