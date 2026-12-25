"use client";

import { Ban, Gauge, KeyRound, Link2, Play, Plus, Power, RotateCw } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { DeviceFirmwarePanel } from "@/components/features/firmware/device-firmware-panel";
import { MeterDialog } from "@/components/features/meters/meter-form";
import { DeviceHealthPanel } from "@/components/features/monitoring/device-health-panel";
import { MetersTable } from "@/components/features/meters/meters-table";
import { Button } from "@/components/ui/button";
import { CopyText, DetailList, EmptyState, ErrorState, PageHeader, Panel, Skeleton, TableSkeleton } from "@/components/ui/data";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, FormError, Input, Select } from "@/components/ui/form";
import { ActionMenu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import { ApiError, errorMessage } from "@/lib/api/errors";
import {
  MAX_PAGE,
  useDevice,
  useMeters,
  useOrganization,
  useResetDeviceKey,
  useSite,
  useUpdateDevice,
  useUpdateMeter,
} from "@/lib/api/queries";
import type { Device, Meter } from "@/lib/api/types";
import { formatDateTime, formatInterval, timeAgo } from "@/lib/format";
import { ApproveDevice } from "./approve-device";
import { DeviceStatusBadge } from "./device-badges";
import { DeviceSettingsForm } from "./device-settings-form";

export function DeviceDetailView() {
  const { deviceId } = useParams<{ deviceId: string }>();
  const query = useDevice(deviceId);

  if (query.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-80" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  return <DeviceDetail device={query.data} />;
}

function DeviceDetail({ device }: { device: Device }) {
  const org = useOrganization(device.organization_id);
  const site = useSite(device.site_id);
  const update = useUpdateDevice(device.id);
  const resetKey = useResetDeviceKey(device.id);
  const [confirm, setConfirm] = useState<"disable" | "reset" | null>(null);

  const title = device.name ?? device.hardware_id;
  const pendingApproval = device.status === "pending" && device.has_key;
  const waitingForKey = device.status === "pending" && !device.has_key;

  const setStatus = async (status: "active" | "disabled") => {
    try {
      await update.mutateAsync({ status });
      toast.success(status === "disabled" ? "Device disabled and disconnected" : "Device re-enabled");
      setConfirm(null);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const doResetKey = async () => {
    try {
      await resetKey.mutateAsync(undefined);
      toast.success("Key reset. The device must register again and be approved.");
      setConfirm(null);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Devices", href: "/devices" }, { label: title }]}
        title={title}
        meta={<DeviceStatusBadge device={device} />}
        description={device.name ? <span className="font-mono text-[13px]">{device.hardware_id}</span> : "ESP32 gateway"}
        actions={
          <>
            {device.status === "disabled" && device.site_id && device.has_key && (
              <Button icon={<Play className="size-4" />} onClick={() => setStatus("active")} loading={update.isPending}>
                Re-enable
              </Button>
            )}
            <ActionMenu
              label="Device actions"
              trigger={<Button variant="secondary" icon={<Power className="size-4" />}>Actions</Button>}
            >
              {device.status !== "disabled" && (
                <MenuItem icon={<Ban />} danger onSelect={() => setConfirm("disable")}>
                  {device.status === "pending" ? "Reject (disable)" : "Disable"}
                </MenuItem>
              )}
              <MenuSeparator />
              <MenuItem icon={<KeyRound />} danger onSelect={() => setConfirm("reset")}>
                Reset key
              </MenuItem>
            </ActionMenu>
          </>
        }
      />

      {waitingForKey && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-info/25 bg-info-bg px-4 py-3 text-[13.5px] text-info">
          <RotateCw className="mt-0.5 size-4 shrink-0" />
          <div>
            <strong className="font-semibold">Key was reset.</strong> This device has to register again with a new key
            (for example after its memory is wiped). It will then appear as pending for approval.
          </div>
        </div>
      )}
      {device.status === "disabled" && (
        <div className="mb-6 rounded-xl border border-danger/25 bg-danger-bg px-4 py-3 text-[13.5px] text-danger">
          This device is disabled: its broker login is removed and its readings are refused.
          {!device.site_id && " It was never approved, so it can't be re-enabled; reset its key to let it register again."}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          {pendingApproval && <ApproveDevice device={device} />}
          {device.site_id && device.status !== "pending" && <DeviceMeters device={device} />}
          {device.status === "active" && <DeviceHealthPanel device={device} />}
          {!pendingApproval && <DeviceSettingsForm device={device} />}
        </div>

        <div className="space-y-6">
          <Panel title="Identity">
            <DetailList
              columns={1}
              items={[
                { label: "Hardware ID", value: <CopyText value={device.hardware_id} className="-ml-1" /> },
                { label: "Device ID", value: <CopyText value={device.id} className="-ml-1 text-muted" /> },
                {
                  label: "Company / factory",
                  value: device.organization_id ? (
                    <>
                      <Link href={`/organizations/${device.organization_id}`} className="hover:text-brand">
                        {org.data?.name ?? "…"}
                      </Link>
                      {device.site_id && (
                        <>
                          {" / "}
                          <Link href={`/sites/${device.site_id}`} className="hover:text-brand">
                            {site.data?.name ?? "…"}
                          </Link>
                        </>
                      )}
                    </>
                  ) : (
                    <span className="text-muted">Not claimed yet</span>
                  ),
                },
                { label: "Firmware", value: device.firmware_version ?? "—", mono: true },
              ]}
            />
          </Panel>
          {device.status !== "pending" && <DeviceFirmwarePanel device={device} />}
          <Panel title="Activity">
            <DetailList
              columns={1}
              items={[
                { label: "Last seen", value: device.last_seen_at ? `${timeAgo(device.last_seen_at)} · ${formatDateTime(device.last_seen_at)}` : "Never" },
                { label: "Last IP address", value: device.last_ip ?? "—", mono: true },
                { label: "Registered", value: formatDateTime(device.registered_at) },
                { label: "Approved", value: formatDateTime(device.approved_at) },
                {
                  label: "Schedule",
                  value: `Reads every ${formatInterval(device.read_interval_ms)}, uploads every ${formatInterval(device.upload_interval_ms)}`,
                },
                {
                  label: "Bus",
                  value: `${device.baud_rate} baud · ${device.data_bits}${device.parity}${device.stop_bits} · ${device.modbus_timeout_ms} ms timeout`,
                },
              ]}
            />
          </Panel>
        </div>
      </div>

      <ConfirmDialog
        open={confirm === "disable"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={device.status === "pending" ? "Reject this device?" : "Disable this device?"}
        description="Its MQTT broker login is removed and its connection is cut at once. Readings it sends are refused."
        confirmLabel="Disable device"
        loading={update.isPending}
        onConfirm={() => setStatus("disabled")}
      >
        <p className="text-muted">
          The gateway keeps its buffered readings. {device.site_id ? "You can re-enable it later." : "Use this for devices you don't recognise."}
        </p>
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm === "reset"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Reset this device's key?"
        description="Use this when a gateway was wiped or replaced and registers with a new key (it gets a 409 until you do)."
        confirmLabel="Reset key"
        confirmText={device.hardware_id}
        loading={resetKey.isPending}
        onConfirm={doResetKey}
      >
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>The device is disconnected and goes back to pending.</li>
          <li>It must register again with its new key, and be approved again.</li>
          <li>Its company and factory are kept as a suggestion for that approval.</li>
        </ul>
      </ConfirmDialog>
    </>
  );
}

function DeviceMeters({ device }: { device: Device }) {
  const siteId = device.site_id!;
  const meters = useMeters(siteId, { device_id: device.id, limit: MAX_PAGE });
  const [adding, setAdding] = useState(false);
  const [linking, setLinking] = useState(false);
  const devices = useMemo(() => new Map([[device.id, device]]), [device]);

  const items = meters.data?.items ?? [];
  const active = items.filter((m) => m.is_active);

  return (
    <Panel
      title="Meters on this gateway"
      description={
        meters.data
          ? `${active.length} active on the RS-485 bus. Each needs a unique slave ID, matching the meter's panel.`
          : undefined
      }
      actions={
        <>
          <Button size="sm" variant="secondary" icon={<Link2 className="size-4" />} onClick={() => setLinking(true)}>
            Link meter
          </Button>
          <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>
            New meter
          </Button>
        </>
      }
      bodyClassName=""
    >
      {meters.isPending ? (
        <TableSkeleton rows={2} cols={5} />
      ) : meters.isError ? (
        <ErrorState error={meters.error} onRetry={() => meters.refetch()} compact />
      ) : items.length === 0 ? (
        <EmptyState
          compact
          icon={<Gauge />}
          title="No meters linked"
          description="Link the factory's meters to this gateway with their slave IDs. The gateway reads them on its next config update."
        />
      ) : (
        <MetersTable siteId={siteId} meters={items} devices={devices} hideDevice />
      )}
      <MeterDialog open={adding} onOpenChange={setAdding} siteId={siteId} preset={{ device_id: device.id }} />
      <LinkMeterDialog open={linking} onOpenChange={setLinking} device={device} />
    </Panel>
  );
}

/** Put an existing meter of the factory on this gateway's bus, at a slave ID. */
function LinkMeterDialog({ open, onOpenChange, device }: { open: boolean; onOpenChange: (o: boolean) => void; device: Device }) {
  const siteId = device.site_id!;
  const meters = useMeters(open ? siteId : null, { is_active: true, limit: MAX_PAGE });
  const update = useUpdateMeter(siteId);
  const [meterId, setMeterId] = useState("");
  const [slaveId, setSlaveId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const candidates = (meters.data?.items ?? []).filter((m) => m.device_id !== device.id);
  const used = (meters.data?.items ?? [])
    .filter((m) => m.device_id === device.id && m.modbus_slave_id !== null)
    .map((m) => m.modbus_slave_id as number)
    .sort((a, b) => a - b);
  const selected: Meter | undefined = candidates.find((m) => m.id === meterId);

  const close = (o: boolean) => {
    if (!o) {
      setMeterId("");
      setSlaveId("");
      setError(null);
    }
    onOpenChange(o);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(slaveId);
    if (!meterId) return setError("Choose a meter.");
    if (!Number.isInteger(n) || n < 1 || n > 247) return setError("The slave ID must be a whole number from 1 to 247.");
    setError(null);
    try {
      await update.mutateAsync({ id: meterId, device_id: device.id, modbus_slave_id: n });
      toast.success("Meter linked");
      close(false);
    } catch (err) {
      setError(err instanceof ApiError && err.code === "slave_id_in_use" ? `Slave ID ${n} is already used on this gateway.` : errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={close} title="Link a meter" description={`Wire a meter of this factory to ${device.name ?? device.hardware_id}.`}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={error} />
        <Field label="Meter" required hint={selected?.device_id ? "It is currently on another gateway and will be moved." : undefined}>
          {(p) => (
            <Select {...p} value={meterId} onChange={(e) => setMeterId(e.target.value)}>
              <option value="">{meters.isPending ? "Loading…" : candidates.length ? "Choose a meter" : "No other active meters in this factory"}</option>
              {candidates.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name ?? m.serial_number ?? "Unnamed meter"}
                  {m.device_id ? " (on another gateway)" : ""}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Slave ID" required hint={used.length ? `Already used on this gateway: ${used.join(", ")}` : "1–247, as set on the meter's panel"}>
          {(p) => <Input {...p} value={slaveId} onChange={(e) => setSlaveId(e.target.value)} type="number" min={1} max={247} inputMode="numeric" />}
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => close(false)} disabled={update.isPending}>Cancel</Button>
          <Button type="submit" loading={update.isPending}>Link meter</Button>
        </div>
      </form>
    </Dialog>
  );
}
