"use client";

import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Device } from "@/lib/api/types";
import { boardLabel, updateStatus } from "@/lib/firmware";

type FirmwareFields = Pick<Device, "board" | "firmware_version" | "firmware_target" | "ota_status">;

/** The gateway's update state as one badge (hover for the explanation). */
export function UpdateBadge({ device }: { device: FirmwareFields }) {
  const s = updateStatus(device);
  return (
    <span title={s.text}>
      <Badge tone={s.tone} dot={s.kind === "in_progress"} pulse={s.kind === "in_progress"}>
        {s.label}
      </Badge>
    </span>
  );
}

/** For tables: the running version, the target when it differs, and what is happening. */
export function FirmwareCell({ device }: { device: FirmwareFields }) {
  const s = updateStatus(device);
  const moving = device.firmware_target && device.firmware_target !== device.firmware_version;
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1 font-mono text-[12.5px]">
        <span>{device.firmware_version ?? "—"}</span>
        {moving && (
          <>
            <ArrowRight className="size-3 text-faint" aria-label="to" />
            <span className="text-brand">{device.firmware_target}</span>
          </>
        )}
      </div>
      {(s.kind === "in_progress" || s.kind === "failed" || s.kind === "pending" || s.kind === "no_ota") && (
        <div className="mt-0.5">
          <UpdateBadge device={device} />
        </div>
      )}
      {device.board && s.kind !== "no_ota" && (
        <div className="text-[11.5px] text-faint">{boardLabel(device.board)}</div>
      )}
    </div>
  );
}
