"use client";

import { Badge } from "@/components/ui/badge";
import type { Device } from "@/lib/api/types";
import { connectivity, timeAgo } from "@/lib/format";

/**
 * One badge for a device's state: pending (or waiting after a key reset), disabled, or,
 * for active devices, whether it is still sending.
 */
export function DeviceStatusBadge({ device }: { device: Device }) {
  if (device.status === "pending") {
    return device.has_key ? (
      <Badge tone="warn" dot pulse>Pending approval</Badge>
    ) : (
      <Badge tone="neutral" dot>Waiting to re-register</Badge>
    );
  }
  if (device.status === "disabled") return <Badge tone="danger" dot>Disabled</Badge>;

  const state = connectivity(device);
  const title = `Last seen ${timeAgo(device.last_seen_at)}`;
  return (
    <span title={title}>
      {state === "online" && <Badge tone="ok" dot pulse>Online</Badge>}
      {state === "late" && <Badge tone="warn" dot>Late</Badge>}
      {state === "offline" && <Badge tone="danger" dot>Offline</Badge>}
      {state === "never" && <Badge tone="info" dot>Approved, not seen yet</Badge>}
    </span>
  );
}
