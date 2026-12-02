import type { Device } from "./api/types";

const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const dateOnly = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function formatDateTime(iso: string | null | undefined) {
  return iso ? dateTime.format(new Date(iso)) : "—";
}

export function formatDate(iso: string | null | undefined) {
  return iso ? dateOnly.format(new Date(iso)) : "—";
}

export function timeAgo(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return "never";
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return "just now";
  if (abs < 3600) return relative.format(Math.round(seconds / 60), "minute");
  if (abs < 86_400) return relative.format(Math.round(seconds / 3600), "hour");
  if (abs < 30 * 86_400) return relative.format(Math.round(seconds / 86_400), "day");
  return formatDate(iso);
}

/** 10000 -> "10 s", 300000 -> "5 min", 250 -> "250 ms". */
export function formatInterval(ms: number) {
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60_000) return `${+(ms / 1000).toFixed(1)} s`;
  if (ms < 3_600_000) return `${+(ms / 60_000).toFixed(1)} min`;
  return `${+(ms / 3_600_000).toFixed(1)} h`;
}

export function formatRatio(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "");
}

export type Connectivity = "online" | "late" | "offline" | "never";

/**
 * Whether an active device is still sending. Every telemetry message updates last_seen_at,
 * so a healthy device is seen at least once per upload interval.
 */
export function connectivity(device: Pick<Device, "last_seen_at" | "upload_interval_ms">, now = Date.now()): Connectivity {
  if (!device.last_seen_at) return "never";
  const age = now - new Date(device.last_seen_at).getTime();
  const expected = device.upload_interval_ms;
  if (age <= expected * 2 + 60_000) return "online";
  if (age <= expected * 6 + 5 * 60_000) return "late";
  return "offline";
}

export function pluralize(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}
