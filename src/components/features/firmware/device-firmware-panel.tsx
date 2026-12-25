"use client";

import { AlertTriangle, CloudDownload, RotateCw, XCircle } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useCan } from "@/components/layout/session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DetailList, Panel } from "@/components/ui/data";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, FormError, Select } from "@/components/ui/form";
import { errorMessage } from "@/lib/api/errors";
import { useFirmwareReleases, useRetryFirmware, useSetFirmwareTarget } from "@/lib/api/queries";
import type { Device } from "@/lib/api/types";
import { boardLabel, cannotAssign, compareVersions, direction, formatSize, updateStatus } from "@/lib/firmware";
import { formatDateTime, timeAgo } from "@/lib/format";
import { PERMISSIONS } from "@/lib/permissions";
import { UpdateBadge } from "./firmware-badges";

/** The device page's firmware section: what it runs, what it should run, and the controls. */
export function DeviceFirmwarePanel({ device }: { device: Device }) {
  const { platformWide } = useCan();
  const canPick = platformWide(PERMISSIONS.devices); // listing releases is platform-wide
  const setTarget = useSetFirmwareTarget(device.id);
  const retry = useRetryFirmware(device.id);
  const [dialog, setDialog] = useState<"assign" | "clear" | "retry" | null>(null);
  const status = updateStatus(device);
  const ota = device.ota_status;

  const clear = async () => {
    try {
      await setTarget.mutateAsync(null);
      toast.success("Target cleared. The gateway keeps the version it runs.");
      setDialog(null);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const doRetry = async () => {
    try {
      await retry.mutateAsync(undefined);
      toast.success(`The gateway will try ${device.firmware_target} again after its next upload.`);
      setDialog(null);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <Panel
      title="Firmware"
      description="Over-the-air updates. The gateway only changes version when you set a target."
      actions={
        status.kind !== "no_ota" &&
        canPick && (
          <Button size="sm" icon={<CloudDownload className="size-4" />} onClick={() => setDialog("assign")}>
            {device.firmware_target ? "Change target" : "Set target"}
          </Button>
        )
      }
    >
      {status.kind === "no_ota" ? (
        <div className="flex items-start gap-3 rounded-lg bg-sunken px-4 py-3 text-[13px] text-muted">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
          <div>
            <p className="font-medium text-fg">Can&apos;t update over the air yet</p>
            <p className="mt-0.5">{status.text}</p>
            <p className="mt-1">Running: <span className="font-mono">{device.firmware_version ?? "unknown"}</span></p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <DetailList
            items={[
              { label: "Running", value: device.firmware_version ?? "—", mono: true },
              { label: "Board", value: `${boardLabel(device.board)} · ${device.board}` },
              {
                label: "Target",
                value: device.firmware_target ? (
                  <span className="font-mono text-[12.5px]">{device.firmware_target}</span>
                ) : (
                  <span className="text-muted">None (left alone)</span>
                ),
              },
              { label: "Update", value: <UpdateBadge device={device} /> },
            ]}
          />
          <p className="text-[13px] text-muted">{status.text}</p>
          {status.kind === "failed" && ota && (
            <div className="rounded-lg border border-danger/25 bg-danger-bg px-4 py-3 text-[13px] text-danger">
              <p className="font-medium">
                {ota.state === "rolled_back" ? "Rolled back from" : "Couldn't install"}{" "}
                <span className="font-mono">{ota.failed_version ?? ota.target ?? device.firmware_target}</span>
              </p>
              {ota.error && <p className="mt-0.5">Reason reported by the gateway: {ota.error}</p>}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-[12.5px] text-muted">
            <span>
              {device.ota_status_at
                ? `Last update report ${timeAgo(device.ota_status_at)} · ${formatDateTime(device.ota_status_at)}`
                : "No update report yet"}
              {device.firmware_target && ` · attempt ${device.firmware_attempt}`}
            </span>
            <div className="flex gap-2">
              {status.kind === "failed" && (
                <Button size="sm" variant="secondary" icon={<RotateCw className="size-3.5" />} onClick={() => setDialog("retry")}>
                  Retry
                </Button>
              )}
              {device.firmware_target && (
                <Button size="sm" variant="ghost" icon={<XCircle className="size-3.5" />} onClick={() => setDialog("clear")}>
                  Clear target
                </Button>
              )}
            </div>
          </div>
          {!canPick && (
            <p className="text-[12.5px] text-faint">Only platform-wide admins can choose a release.</p>
          )}
        </div>
      )}

      {dialog === "assign" && <AssignTargetDialog device={device} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={dialog === "clear"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Clear the target version?"
        description="The gateway keeps whatever it runs now. An update that is already downloading finishes."
        confirmLabel="Clear target"
        tone="primary"
        loading={setTarget.isPending}
        onConfirm={clear}
      />
      <ConfirmDialog
        open={dialog === "retry"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={`Try ${device.firmware_target} again?`}
        description="Do this once the cause is fixed (e.g. a better network, or a new release). The gateway downloads and installs it again, with the same safety checks and 10-minute trial."
        confirmLabel="Retry update"
        tone="primary"
        loading={retry.isPending}
        onConfirm={doRetry}
      />
    </Panel>
  );
}

function AssignTargetDialog({ device, onClose }: { device: Device; onClose: () => void }) {
  const releases = useFirmwareReleases();
  const setTarget = useSetFirmwareTarget(device.id);
  const [version, setVersion] = useState(device.firmware_target ?? "");
  const [error, setError] = useState<string | null>(null);

  const options = useMemo(
    () =>
      (releases.data?.items ?? [])
        .filter((r) => cannotAssign(device, r) === null)
        .sort((a, b) => compareVersions(b.version, a.version)),
    [releases.data, device],
  );
  const chosen = options.find((r) => r.version === version);
  const way = chosen ? direction(device.firmware_version, chosen.version) : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chosen) return setError("Choose a release.");
    setError(null);
    try {
      await setTarget.mutateAsync(chosen.version);
      toast.success(`Target set to ${chosen.version}. The gateway picks it up after its next upload.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Set the firmware target"
      description={`${device.name ?? device.hardware_id} · ${boardLabel(device.board)} · runs ${device.firmware_version ?? "unknown"}`}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={error} />
        <Field
          label="Release"
          required
          hint={
            releases.isPending
              ? undefined
              : options.length === 0
                ? "No releases for this board yet. Releases are uploaded by the GitHub workflow when a version tag is pushed."
                : `Only releases built for ${boardLabel(device.board)} gateways that aren't retired.`
          }
        >
          {(p) => (
            <Select {...p} value={version} onChange={(e) => setVersion(e.target.value)}>
              <option value="">{releases.isPending ? "Loading…" : "Choose a version"}</option>
              {options.map((r) => (
                <option key={r.id} value={r.version}>
                  {r.version} · {formatSize(r.size)} · uploaded {timeAgo(r.created_at)}
                  {r.version === device.firmware_version ? " (running now)" : ""}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {releases.isError && <FormError message={errorMessage(releases.error)} />}

        {way === "downgrade" && (
          <p className="flex items-start gap-2 rounded-lg bg-warn-bg px-3 py-2 text-[13px] text-warn">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            This is an older version than the gateway runs ({device.firmware_version}). Downgrade only to undo a bad release.
          </p>
        )}
        {way === "reinstall" && (
          <p className="rounded-lg bg-sunken px-3 py-2 text-[13px] text-muted">The gateway already runs this version: nothing will be installed.</p>
        )}

        <ul className="list-disc space-y-1 pl-5 text-[13px] text-muted">
          <li>It learns about the target with its next upload (at the latest within an hour).</li>
          <li>It uploads its buffered readings first and keeps reading meters while downloading.</li>
          <li>It checks the size, checksum and signature, then restarts on a 10-minute trial and switches back by itself if the new version doesn&apos;t work.</li>
          <li>
            Try a new version on one gateway first; then use <Link href="/firmware" className="text-brand hover:underline">Firmware</Link> to assign it to many.
          </li>
        </ul>

        <div className="flex items-center justify-end gap-2 pt-2">
          {chosen && <Badge tone="brand">{chosen.version}</Badge>}
          <Button variant="secondary" onClick={onClose} disabled={setTarget.isPending}>Cancel</Button>
          <Button type="submit" loading={setTarget.isPending} disabled={!chosen}>Set target</Button>
        </div>
      </form>
    </Dialog>
  );
}
