"use client";

import { Archive, ArchiveRestore, Pencil, Unplug } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { ActiveBadge, Badge } from "@/components/ui/badge";
import { Table, Td, Th } from "@/components/ui/data";
import { ConfirmDialog } from "@/components/ui/dialog";
import { ActionMenu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import { errorMessage } from "@/lib/api/errors";
import { useMeterModelNames } from "@/lib/api/lookups";
import { useUpdateMeter } from "@/lib/api/queries";
import { METER_ROLES, type Device, type Meter } from "@/lib/api/types";
import { formatRatio } from "@/lib/format";
import { MeterDialog } from "./meter-form";

export function MetersTable({
  siteId,
  meters,
  zoneNames,
  devices,
  hideDevice,
  dimmed,
}: {
  siteId: string;
  meters: Meter[];
  zoneNames?: Map<string, string>;
  devices?: Map<string, Device>;
  hideDevice?: boolean;
  dimmed?: boolean;
}) {
  const modelNames = useMeterModelNames();
  const update = useUpdateMeter(siteId);
  const [editing, setEditing] = useState<Meter | null>(null);
  const [deactivating, setDeactivating] = useState<Meter | null>(null);

  const patch = async (meter: Meter, body: Parameters<typeof update.mutateAsync>[0], message: string) => {
    try {
      await update.mutateAsync({ ...body, id: meter.id });
      toast.success(message);
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    }
  };

  return (
    <>
      <Table>
        <thead>
          <tr>
            <Th>Meter</Th>
            <Th>Model</Th>
            {zoneNames && <Th>Zone</Th>}
            {!hideDevice && <Th>Gateway</Th>}
            <Th>Slave ID</Th>
            <Th>CT / PT</Th>
            <Th>Status</Th>
            <Th className="w-10"><span className="sr-only">Actions</span></Th>
          </tr>
        </thead>
        <tbody className={dimmed ? "opacity-60" : undefined}>
          {meters.map((m) => {
            const device = m.device_id ? devices?.get(m.device_id) : undefined;
            return (
              <tr key={m.id} className="hover:bg-sunken/50">
                <Td>
                  <button type="button" onClick={() => setEditing(m)} className="text-left font-medium hover:text-brand">
                    {m.name ?? <span className="text-muted italic">Unnamed meter</span>}
                  </button>
                  <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
                    <span>{m.phase_type === "three" ? "3-phase" : "1-phase"}</span>
                    <span aria-hidden>·</span>
                    <span>{METER_ROLES[m.role] ?? m.role}</span>
                    {m.serial_number && (
                      <>
                        <span aria-hidden>·</span>
                        <span className="font-mono">{m.serial_number}</span>
                      </>
                    )}
                  </div>
                </Td>
                <Td className="text-muted">{modelNames.get(m.meter_model_id) ?? "—"}</Td>
                {zoneNames && <Td className="text-muted">{m.zone_id ? (zoneNames.get(m.zone_id) ?? "—") : "—"}</Td>}
                {!hideDevice && (
                  <Td>
                    {m.device_id ? (
                      <Link href={`/devices/${m.device_id}`} className="hover:text-brand">
                        {device?.name ?? <span className="font-mono text-[12.5px]">{device?.hardware_id ?? "Device"}</span>}
                      </Link>
                    ) : (
                      <Badge tone="neutral">Not wired</Badge>
                    )}
                  </Td>
                )}
                <Td className="num font-mono">{m.modbus_slave_id ?? "—"}</Td>
                <Td className="num text-muted">
                  {formatRatio(m.ct_ratio)} / {formatRatio(m.pt_ratio)}
                </Td>
                <Td>
                  <ActiveBadge active={m.is_active} off="Deactivated" />
                </Td>
                <Td>
                  <ActionMenu label={`Actions for ${m.name ?? "meter"}`}>
                    <MenuItem icon={<Pencil />} onSelect={() => setEditing(m)}>Edit</MenuItem>
                    {m.device_id && (
                      <MenuItem
                        icon={<Unplug />}
                        onSelect={() => patch(m, { id: m.id, device_id: null, modbus_slave_id: null }, "Meter unlinked from its gateway")}
                      >
                        Unlink from gateway
                      </MenuItem>
                    )}
                    <MenuSeparator />
                    {m.is_active ? (
                      <MenuItem icon={<Archive />} danger onSelect={() => setDeactivating(m)}>
                        Deactivate
                      </MenuItem>
                    ) : (
                      <MenuItem icon={<ArchiveRestore />} onSelect={() => patch(m, { id: m.id, is_active: true }, "Meter reactivated")}>
                        Reactivate
                      </MenuItem>
                    )}
                  </ActionMenu>
                </Td>
              </tr>
            );
          })}
        </tbody>
      </Table>

      <MeterDialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} siteId={siteId} meter={editing ?? undefined} />
      <ConfirmDialog
        open={deactivating !== null}
        onOpenChange={(o) => !o && setDeactivating(null)}
        title={`Deactivate ${deactivating?.name ?? "this meter"}?`}
        description="Meters are never deleted, so its readings stay. The gateway stops reading it after its next config update."
        confirmLabel="Deactivate meter"
        loading={update.isPending}
        onConfirm={async () => {
          if (deactivating && (await patch(deactivating, { id: deactivating.id, is_active: false }, "Meter deactivated"))) {
            setDeactivating(null);
          }
        }}
      >
        {deactivating?.modbus_slave_id && (
          <p className="text-muted">
            Its slave ID {deactivating.modbus_slave_id} becomes free for a replacement meter.
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}
