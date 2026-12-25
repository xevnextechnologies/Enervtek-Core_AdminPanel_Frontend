"use client";

import { Activity, AlertTriangle, CheckCircle2, Cpu, RefreshCw, WifiOff } from "lucide-react";
import { useMemo, useState } from "react";
import { FirmwareCell } from "@/components/features/firmware/firmware-badges";
import { useCan } from "@/components/layout/session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Panel,
  RowLink,
  SearchInput,
  Segmented,
  Skeleton,
  StatCard,
  Table,
  Td,
  Th,
} from "@/components/ui/data";
import { useOrganizationNames } from "@/lib/api/lookups";
import { useMonitoring } from "@/lib/api/queries";
import type { GatewayHealth } from "@/lib/api/types";
import { formatDateTime, pluralize, timeAgo } from "@/lib/format";
import { formatBytes, formatUptime, signalQuality } from "@/lib/monitoring";
import { PERMISSIONS } from "@/lib/permissions";
import { FlagGuide, FlagGuideButton } from "./flag-guide";
import { ConnectivityBadge, IntakePanel, IssueChips, NeedsAttention, QuarantinePanel } from "./monitoring-parts";

type Filter = "all" | "attention" | "offline";

export function MonitoringView() {
  const query = useMonitoring();
  const { platformWide } = useCan();
  const platform = platformWide(PERMISSIONS.devices);

  return (
    <>
      <PageHeader
        title="Monitoring"
        description="Is every gateway sending, healthy and up to date, and is the server storing what arrives? Refreshed every minute."
        actions={
          <>
            <FlagGuideButton />
            {query.data && (
              <span className="text-[12.5px] text-muted" title={formatDateTime(query.data.generated_at)}>
                Updated {timeAgo(query.data.generated_at)}
              </span>
            )}
            <Button
              variant="secondary"
              icon={<RefreshCw className={query.isFetching ? "size-4 animate-spin" : "size-4"} />}
              onClick={() => query.refetch()}
            >
              Refresh
            </Button>
          </>
        }
      />

      {query.isPending ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[104px] rounded-xl" />)}
          </div>
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Online"
              value={
                <>
                  {query.data.devices.online}
                  <span className="text-[16px] font-semibold text-faint"> / {query.data.devices.active}</span>
                </>
              }
              hint={`${query.data.devices.late} late · ${query.data.devices.offline} offline · ${query.data.devices.never_seen} not seen yet`}
              icon={<Activity />}
              tone="brand"
            />
            <StatCard
              label="Critical"
              value={query.data.devices.critical}
              hint="Offline, no meter answering, …"
              icon={<WifiOff />}
              tone={query.data.devices.critical ? "warn" : undefined}
            />
            <StatCard
              label="Warnings"
              value={query.data.devices.warning}
              hint="Late, backlog, weak signal, failed update, …"
              icon={<AlertTriangle />}
              tone={query.data.devices.warning ? "warn" : undefined}
            />
            <StatCard
              label="Healthy"
              value={query.data.devices.healthy}
              hint={`${query.data.devices.pending} pending · ${query.data.devices.disabled} disabled`}
              icon={<CheckCircle2 />}
            />
          </div>

          {platform && (query.data.ingest || query.data.quarantine) && (
            <div className="mb-6 grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              {query.data.ingest && <IntakePanel ingest={query.data.ingest} />}
              {query.data.quarantine && <QuarantinePanel quarantine={query.data.quarantine} />}
            </div>
          )}

          <div className="space-y-6">
            <Panel
              title="Needs attention"
              description="Gateways with a critical issue or a warning, worst first. Open one for its meters and history."
              bodyClassName=""
            >
              <NeedsAttention gateways={query.data.gateways} />
            </Panel>
            <FleetTable gateways={query.data.gateways} />
            <Panel
              title="What the flags mean"
              description="Every badge on this page, what it means and what to do. The same guide opens from the “What do the flags mean?” button on the other pages."
            >
              <FlagGuide />
            </Panel>
          </div>
        </>
      )}
    </>
  );
}

function FleetTable({ gateways }: { gateways: GatewayHealth[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const orgNames = useOrganizationNames();

  const attention = gateways.filter((g) => g.severity === "critical" || g.severity === "warning").length;
  const offline = gateways.filter((g) => g.connectivity === "offline").length;
  const rows = useMemo(() => {
    const term = search.toLowerCase();
    return gateways.filter((g) => {
      if (filter === "attention" && g.severity !== "critical" && g.severity !== "warning") return false;
      if (filter === "offline" && g.connectivity !== "offline") return false;
      if (!term) return true;
      return [g.name, g.hardware_id, g.site_name, g.organization_id ? orgNames.get(g.organization_id) : null]
        .some((s) => s?.toLowerCase().includes(term));
    });
  }, [gateways, filter, search, orgNames]);

  return (
    <div className="card">
      <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-[15px] font-semibold">All active gateways</h2>
          <p className="text-[13px] text-muted">From each gateway&apos;s latest health report, sent with every upload.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Segmented<Filter>
            label="Filter gateways"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All" },
              { value: "attention", label: "Needs attention", count: attention },
              { value: "offline", label: "Offline", count: offline },
            ]}
          />
          <SearchInput value={search} onChange={setSearch} placeholder="Gateway, factory or company" />
        </div>
      </div>
      {rows.length === 0 ? (
        <EmptyState
          icon={<Cpu />}
          title={gateways.length === 0 ? "No active gateways" : "No gateways match"}
          description={gateways.length === 0 ? "Approve a gateway into a factory and it appears here." : "Try another filter."}
        />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Gateway</Th>
              <Th>Status</Th>
              <Th>Issues</Th>
              <Th>Meters</Th>
              <Th>Signal</Th>
              <Th>Memory</Th>
              <Th className="text-right">Buffered</Th>
              <Th>Uptime</Th>
              <Th>Firmware</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((g) => {
              const signal = signalQuality(g.rssi_dbm);
              return (
                <tr key={g.id} className="hover:bg-sunken/50">
                  <Td>
                    <RowLink href={`/devices/${g.id}`}>{g.name ?? g.hardware_id}</RowLink>
                    <div className="text-[12px] text-muted">
                      {[g.organization_id ? orgNames.get(g.organization_id) : null, g.site_name].filter(Boolean).join(" / ") || g.hardware_id}
                    </div>
                  </Td>
                  <Td>
                    <ConnectivityBadge state={g.connectivity} lastSeen={g.last_seen_at} />
                    <div className="mt-0.5 text-[11.5px] text-faint">{timeAgo(g.last_seen_at)}</div>
                  </Td>
                  <Td><IssueChips issues={g.issues} /></Td>
                  <Td className="num whitespace-nowrap">
                    {g.meter_count === 0 ? (
                      <span className="text-faint">none</span>
                    ) : g.meters_failing > 0 ? (
                      <span className="text-danger" title={`${g.meters_failing} not answering`}>
                        {g.meter_count - g.meters_failing} / {g.meter_count} ok
                      </span>
                    ) : (
                      <span>{g.meter_count} ok</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap">
                    {g.rssi_dbm === null ? (
                      <span className="text-faint" title="Ethernet, or no recent report">—</span>
                    ) : (
                      <span title={`${g.rssi_dbm} dBm`}>
                        <Badge tone={signal.tone}>{signal.label}</Badge>
                        <span className="num ml-1.5 text-[12px] text-muted">{g.rssi_dbm}</span>
                      </span>
                    )}
                  </Td>
                  <Td className="num whitespace-nowrap text-muted">{formatBytes(g.free_heap_bytes)}</Td>
                  <Td className="num text-right">{g.buffered_readings?.toLocaleString() ?? "—"}</Td>
                  <Td className="whitespace-nowrap text-muted">
                    {formatUptime(g.uptime_s)}
                    {g.restarts_24h > 0 && (
                      <div className="text-[11.5px] text-faint">{pluralize(g.restarts_24h, "restart")} / 24 h</div>
                    )}
                  </Td>
                  <Td>
                    <FirmwareCell
                      device={{
                        board: g.board,
                        firmware_version: g.firmware_version,
                        firmware_target: g.firmware_target,
                        ota_status: g.ota_state ? { state: g.ota_state } : null,
                      }}
                    />
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </div>
  );
}
