"use client";

import { Archive, CloudDownload, Cpu, PackageOpen, RefreshCw, Rocket } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Panel,
  RowLink,
  Segmented,
  StatCard,
  Table,
  TableSkeleton,
  Td,
  Th,
} from "@/components/ui/data";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Checkbox, FormError } from "@/components/ui/form";
import { errorMessage } from "@/lib/api/errors";
import { useOrganizationNames } from "@/lib/api/lookups";
import { useAssignFirmware, useFirmwareReleases, useMonitoring, useRetireRelease } from "@/lib/api/queries";
import type { FirmwareRelease, GatewayHealth } from "@/lib/api/types";
import { boardLabel, cannotAssign, direction, formatSize, groupReleases, updateStatus, type UpdateKind } from "@/lib/firmware";
import { formatDateTime, timeAgo } from "@/lib/format";
import { FlagGuideButton } from "@/components/features/monitoring/flag-guide";
import { FirmwareCell, UpdateBadge } from "./firmware-badges";

/** A gateway row's firmware fields in the shape `updateStatus` expects. */
function asDevice(g: GatewayHealth) {
  return {
    board: g.board,
    firmware_version: g.firmware_version,
    firmware_target: g.firmware_target,
    ota_status: g.ota_state ? { state: g.ota_state } : null,
  };
}

type FleetFilter = "all" | "attention" | "updating" | "no_ota";

export function FirmwareView() {
  const releases = useFirmwareReleases();
  const monitoring = useMonitoring();
  const [assigning, setAssigning] = useState<FirmwareRelease | null>(null);
  const [retiring, setRetiring] = useState<FirmwareRelease | null>(null);
  const retire = useRetireRelease();

  const gateways = useMemo(() => monitoring.data?.gateways ?? [], [monitoring.data]);
  const kinds = useMemo(() => {
    const counts: Record<UpdateKind, number> = { no_ota: 0, unmanaged: 0, up_to_date: 0, pending: 0, in_progress: 0, failed: 0 };
    for (const g of gateways) counts[updateStatus(asDevice(g)).kind] += 1;
    return counts;
  }, [gateways]);
  const groups = useMemo(() => groupReleases(releases.data?.items ?? []), [releases.data]);

  const doRetire = async () => {
    if (!retiring) return;
    try {
      await retire.mutateAsync(retiring.id);
      toast.success(`${retiring.version} for ${boardLabel(retiring.board)} retired`);
      setRetiring(null);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <>
      <PageHeader
        title="Firmware"
        description="Over-the-air updates for the gateways. Pushing a version tag on GitHub builds, signs and uploads a release here; nothing is installed until you assign it."
        actions={
          <>
            <FlagGuideButton label="What do the badges mean?" />
            <Button
              variant="secondary"
              icon={<RefreshCw className={releases.isFetching || monitoring.isFetching ? "size-4 animate-spin" : "size-4"} />}
              onClick={() => {
                releases.refetch();
                monitoring.refetch();
              }}
            >
              Refresh
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Up to date" value={monitoring.isPending ? "…" : kinds.up_to_date} hint="Running their target version" icon={<Cpu />} tone="brand" />
        <StatCard
          label="Updating"
          value={monitoring.isPending ? "…" : kinds.in_progress + kinds.pending}
          hint={`${kinds.in_progress} in progress, ${kinds.pending} waiting for the gateway`}
          icon={<CloudDownload />}
        />
        <StatCard
          label="Update failed"
          value={monitoring.isPending ? "…" : kinds.failed}
          hint="Back on their previous version"
          icon={<Rocket />}
          tone={kinds.failed ? "warn" : undefined}
        />
        <StatCard
          label="Need a USB flash"
          value={monitoring.isPending ? "…" : kinds.no_ota}
          hint="Firmware without OTA updates"
          icon={<Cpu />}
          tone={kinds.no_ota ? "warn" : undefined}
        />
      </div>

      <div className="space-y-6">
        <Panel
          title="Releases"
          description="Each version is built for both boards: Wi-Fi gateways and Ethernet gateways need their own image. Retire a bad release so it can't be assigned again."
          bodyClassName=""
        >
          {releases.isPending ? (
            <TableSkeleton rows={3} cols={6} />
          ) : releases.isError ? (
            <ErrorState error={releases.error} onRetry={() => releases.refetch()} compact />
          ) : groups.length === 0 ? (
            <EmptyState
              compact
              icon={<PackageOpen />}
              title="No releases yet"
              description="Set kFirmwareVersion in the firmware, then push a matching tag (git tag v1.2.0 && git push --tags). The GitHub workflow tests, builds, signs and uploads it."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Version</Th>
                  <Th>Board</Th>
                  <Th>Size</Th>
                  <Th>Uploaded</Th>
                  <Th>Commit</Th>
                  <Th className="text-right">Target of</Th>
                  <Th className="text-right">Running on</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {groups.flatMap((group) =>
                  group.releases.map((r, i) => (
                    <tr key={r.id} className={r.retired_at ? "opacity-60" : "hover:bg-sunken/50"}>
                      <Td>
                        {i === 0 && <span className="font-mono text-[13px] font-semibold">{group.version}</span>}
                      </Td>
                      <Td>
                        <span>{boardLabel(r.board)}</span>
                        {r.retired_at && (
                          <Badge tone="neutral" className="ml-2">Retired</Badge>
                        )}
                      </Td>
                      <Td className="text-muted">{formatSize(r.size)}</Td>
                      <Td className="text-muted">
                        <span title={formatDateTime(r.created_at)}>{timeAgo(r.created_at)}</span>
                      </Td>
                      <Td className="font-mono text-[12px] text-muted" >
                        <span title={`SHA-256 ${r.sha256}`}>{r.git_sha ? r.git_sha.slice(0, 8) : "—"}</span>
                      </Td>
                      <Td className="num text-right">{r.targeted_by}</Td>
                      <Td className="num text-right">{r.running_on}</Td>
                      <Td className="text-right">
                        {!r.retired_at && (
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="secondary" icon={<CloudDownload className="size-3.5" />} onClick={() => setAssigning(r)}>
                              Assign
                            </Button>
                            <Button size="sm" variant="ghost" icon={<Archive className="size-3.5" />} onClick={() => setRetiring(r)} aria-label={`Retire ${r.version} for ${boardLabel(r.board)}`}>
                              Retire
                            </Button>
                          </div>
                        )}
                      </Td>
                    </tr>
                  )),
                )}
              </tbody>
            </Table>
          )}
        </Panel>

        <FleetFirmware gateways={gateways} loading={monitoring.isPending} error={monitoring.isError ? monitoring.error : null} onRetry={() => monitoring.refetch()} />
      </div>

      {assigning && <AssignDialog release={assigning} gateways={gateways} onClose={() => setAssigning(null)} />}
      <ConfirmDialog
        open={retiring !== null}
        onOpenChange={(o) => !o && setRetiring(null)}
        title={retiring ? `Retire ${retiring.version} for ${boardLabel(retiring.board)}?` : ""}
        description="It can't be assigned any more. Gateways that already run it or have it as their target are not changed: give them another target."
        confirmLabel="Retire release"
        loading={retire.isPending}
        onConfirm={doRetire}
      />
    </>
  );
}

function FleetFirmware({
  gateways,
  loading,
  error,
  onRetry,
}: {
  gateways: GatewayHealth[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  const [filter, setFilter] = useState<FleetFilter>("all");
  const orgNames = useOrganizationNames();
  const rows = gateways.filter((g) => {
    const kind = updateStatus(asDevice(g)).kind;
    if (filter === "attention") return kind === "failed";
    if (filter === "updating") return kind === "in_progress" || kind === "pending";
    if (filter === "no_ota") return kind === "no_ota";
    return true;
  });

  return (
    <Panel
      title="Gateways"
      description="What each active gateway runs and is meant to run. Set a single gateway's target on its own page."
      actions={
        <Segmented<FleetFilter>
          label="Filter gateways"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All" },
            { value: "updating", label: "Updating" },
            { value: "attention", label: "Failed" },
            { value: "no_ota", label: "No OTA" },
          ]}
        />
      }
      bodyClassName=""
    >
      {loading ? (
        <TableSkeleton rows={3} cols={5} />
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} compact />
      ) : rows.length === 0 ? (
        <EmptyState compact icon={<Cpu />} title={filter === "all" ? "No active gateways" : "None"} />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Gateway</Th>
              <Th>Company / factory</Th>
              <Th>Firmware</Th>
              <Th>Update</Th>
              <Th className="text-right">Last seen</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((g) => (
              <tr key={g.id} className="hover:bg-sunken/50">
                <Td>
                  <RowLink href={`/devices/${g.id}`}>{g.name ?? g.hardware_id}</RowLink>
                  {g.name && <div className="font-mono text-[12px] text-muted">{g.hardware_id}</div>}
                </Td>
                <Td className="text-muted">
                  {(g.organization_id && orgNames.get(g.organization_id)) ?? "—"}
                  {g.site_name && ` / ${g.site_name}`}
                </Td>
                <Td><FirmwareCell device={asDevice(g)} /></Td>
                <Td><UpdateBadge device={asDevice(g)} /></Td>
                <Td className="text-right text-muted">
                  <span title={formatDateTime(g.last_seen_at)}>{timeAgo(g.last_seen_at)}</span>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Panel>
  );
}

/** Give one release to several gateways of its board. */
function AssignDialog({ release, gateways, onClose }: { release: FirmwareRelease; gateways: GatewayHealth[]; onClose: () => void }) {
  const assign = useAssignFirmware();
  const orgNames = useOrganizationNames();
  const eligible = gateways.filter((g) => cannotAssign(g, release) === null);
  const others = gateways.length - eligible.length;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [failures, setFailures] = useState<{ name: string; message: string }[]>([]);

  const toggle = (id: string, on: boolean) =>
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const all = eligible.length > 0 && eligible.every((g) => selected.has(g.id));

  const submit = async () => {
    const ids = eligible.filter((g) => selected.has(g.id)).map((g) => g.id);
    const results = await assign.mutateAsync({ version: release.version, deviceIds: ids });
    const failed = results.filter((r) => r.error !== null);
    const done = results.length - failed.length;
    if (done) toast.success(`${release.version} assigned to ${done} gateway${done === 1 ? "" : "s"}`);
    if (failed.length) {
      setFailures(
        failed.map((f) => {
          const g = eligible.find((x) => x.id === f.deviceId);
          return { name: g?.name ?? g?.hardware_id ?? f.deviceId, message: errorMessage(f.error) };
        }),
      );
      setSelected(new Set(failed.map((f) => f.deviceId)));
    } else {
      onClose();
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      title={`Assign ${release.version} (${boardLabel(release.board)})`}
      description="Each selected gateway downloads it after its next upload, installs it, and keeps it only if it works within its 10-minute trial."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={assign.isPending}>Close</Button>
          <Button onClick={submit} loading={assign.isPending} disabled={selected.size === 0}>
            Assign to {selected.size} gateway{selected.size === 1 ? "" : "s"}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-[13.5px]">
        <p className="rounded-lg bg-info-bg px-3 py-2 text-[13px] text-info">
          Roll out in steps: one gateway first, watch it on the Monitoring page for an hour, then the rest.
        </p>
        {failures.length > 0 && (
          <FormError
            message={`Not assigned (still selected): ${failures.map((f) => `${f.name}: ${f.message}`).join("; ")}`}
          />
        )}
        {eligible.length === 0 ? (
          <p className="text-muted">No active {boardLabel(release.board)} gateway that updates over the air.</p>
        ) : (
          <>
            <Checkbox
              label={`All ${eligible.length} ${boardLabel(release.board)} gateways`}
              checked={all}
              onChange={(e) => setSelected(e.target.checked ? new Set(eligible.map((g) => g.id)) : new Set())}
            />
            <ul className="max-h-80 divide-y divide-line overflow-y-auto rounded-lg border border-line">
              {eligible.map((g) => {
                const way = direction(g.firmware_version, release.version);
                return (
                  <li key={g.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <Checkbox
                      label={g.name ?? g.hardware_id}
                      description={[
                        g.organization_id ? orgNames.get(g.organization_id) : null,
                        g.site_name,
                        `runs ${g.firmware_version ?? "unknown"}`,
                        g.firmware_target ? `target ${g.firmware_target}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      checked={selected.has(g.id)}
                      onChange={(e) => toggle(g.id, e.target.checked)}
                    />
                    <span className="flex shrink-0 gap-1">
                      {g.connectivity !== "online" && <Badge tone="warn">{g.connectivity === "never" ? "not seen" : g.connectivity}</Badge>}
                      {way === "downgrade" && <Badge tone="warn">Downgrade</Badge>}
                      {way === "reinstall" && <Badge tone="neutral">Runs it</Badge>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {others > 0 && (
          <p className="text-[12.5px] text-muted">
            {others} other active gateway{others === 1 ? " isn't" : "s aren't"} listed: another board, or firmware without OTA updates.
          </p>
        )}
      </div>
    </Dialog>
  );
}
