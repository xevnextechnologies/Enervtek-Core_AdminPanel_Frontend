"use client";

import { Cpu, RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { FirmwareCell } from "@/components/features/firmware/firmware-badges";
import { FlagGuideButton } from "@/components/features/monitoring/flag-guide";
import { IssueChips } from "@/components/features/monitoring/monitoring-parts";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  RowLink,
  SearchInput,
  Segmented,
  Table,
  TableSkeleton,
  Td,
  Th,
} from "@/components/ui/data";
import { Select } from "@/components/ui/form";
import { useOrganizationNames } from "@/lib/api/lookups";
import { useDevices, useMonitoring } from "@/lib/api/queries";
import type { DeviceStatus } from "@/lib/api/types";
import { formatDateTime, timeAgo } from "@/lib/format";
import { DeviceStatusBadge } from "./device-badges";

const LIMIT = 25;
type Filter = "all" | DeviceStatus;

export function DevicesView() {
  const [status, setStatus] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [offset, setOffset] = useState(0);
  const orgNames = useOrganizationNames();

  const query = useDevices(
    {
      status: status === "all" ? undefined : status,
      search: search || undefined,
      organization_id: organizationId || undefined,
      limit: LIMIT,
      offset,
    },
    { refetchInterval: 30_000 },
  );
  const pendingCount = useDevices({ status: "pending", limit: 1 }, { refetchInterval: 30_000 }).data?.total;
  // Issues of active gateways, from the Monitoring page's query.
  const monitoring = useMonitoring();
  const health = useMemo(() => new Map((monitoring.data?.gateways ?? []).map((g) => [g.id, g])), [monitoring.data]);

  const reset = () => setOffset(0);
  const filtered = status !== "all" || Boolean(search) || Boolean(organizationId);

  return (
    <>
      <PageHeader
        title="Devices"
        description="ESP32 gateways. Each one registers itself on first boot and waits here until you approve it into a factory."
        actions={
          <>
            <FlagGuideButton />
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

      <div className="card">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <Segmented<Filter>
            label="Device status"
            value={status}
            onChange={(v) => {
              setStatus(v);
              reset();
            }}
            options={[
              { value: "all", label: "All" },
              { value: "pending", label: "Pending", count: pendingCount },
              { value: "active", label: "Active" },
              { value: "disabled", label: "Disabled" },
            ]}
          />
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="sm:w-56">
              <Select
                aria-label="Company"
                value={organizationId}
                onChange={(e) => {
                  setOrganizationId(e.target.value);
                  reset();
                }}
              >
                <option value="">All companies</option>
                {[...orgNames.entries()].map(([id, name]) => (
                  <option key={id} value={id}>{name}</option>
                ))}
              </Select>
            </div>
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                reset();
              }}
              placeholder="Hardware ID or name"
            />
          </div>
        </div>

        {query.isPending ? (
          <TableSkeleton cols={6} />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : query.data.items.length === 0 ? (
          <EmptyState
            icon={<Cpu />}
            title={filtered ? "No devices match" : "No devices yet"}
            description={
              filtered
                ? "Try another filter."
                : "Flash the EnervTek firmware on an ESP32 and power it on. It registers itself and appears here as pending."
            }
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Device</Th>
                  <Th>Status</Th>
                  <Th>Company</Th>
                  <Th>Health</Th>
                  <Th>Firmware</Th>
                  <Th>Last seen</Th>
                  <Th className="text-right">Registered</Th>
                </tr>
              </thead>
              <tbody className={query.isPlaceholderData ? "opacity-60" : undefined}>
                {query.data.items.map((d) => (
                  <tr key={d.id} className="hover:bg-sunken/50">
                    <Td>
                      <RowLink href={`/devices/${d.id}`}>{d.name ?? <span className="text-muted italic">Unnamed</span>}</RowLink>
                      <div className="font-mono text-[12px] text-muted">{d.hardware_id}</div>
                    </Td>
                    <Td>
                      <DeviceStatusBadge device={d} />
                    </Td>
                    <Td className="text-muted">
                      {d.organization_id ? (orgNames.get(d.organization_id) ?? "—") : <span className="text-faint">Unclaimed</span>}
                    </Td>
                    <Td>
                      {health.get(d.id) ? <IssueChips issues={health.get(d.id)!.issues} max={2} /> : <span className="text-faint">—</span>}
                    </Td>
                    <Td>
                      <FirmwareCell device={d} />
                    </Td>
                    <Td className="text-muted" >
                      <span title={formatDateTime(d.last_seen_at)}>{timeAgo(d.last_seen_at)}</span>
                    </Td>
                    <Td className="text-right text-muted">
                      <span title={formatDateTime(d.registered_at)}>{timeAgo(d.registered_at)}</span>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination total={query.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
          </>
        )}
      </div>
    </>
  );
}
