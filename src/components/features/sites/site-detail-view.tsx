"use client";

import { Cpu, Gauge, Pause, Pencil, Play, Plus } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { DeviceStatusBadge } from "@/components/features/devices/device-badges";
import { MeterDialog } from "@/components/features/meters/meter-form";
import { MetersTable } from "@/components/features/meters/meters-table";
import { useCan } from "@/components/layout/session";
import { ActiveBadge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import {
  DetailList,
  EmptyState,
  ErrorState,
  PageHeader,
  Panel,
  RowLink,
  SearchInput,
  Segmented,
  Skeleton,
  Table,
  TableSkeleton,
  Tabs,
  Td,
  Th,
} from "@/components/ui/data";
import { ConfirmDialog } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/api/errors";
import { flattenZones } from "@/lib/api/lookups";
import { MAX_PAGE, useDevices, useMeters, useOrganization, useSite, useUpdateSite, useZones } from "@/lib/api/queries";
import type { Device, Site } from "@/lib/api/types";
import { formatDateTime, timeAgo } from "@/lib/format";
import { PERMISSIONS } from "@/lib/permissions";
import { SiteDialog } from "./site-form";
import { ZoneTree } from "./zone-tree";

type Tab = "meters" | "zones" | "devices" | "details";

export function SiteDetailView() {
  const { siteId } = useParams<{ siteId: string }>();
  const site = useSite(siteId);
  if (site.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }
  if (site.isError) return <ErrorState error={site.error} onRetry={() => site.refetch()} />;
  return <SiteDetail site={site.data} />;
}

function SiteDetail({ site }: { site: Site }) {
  const { can } = useCan();
  const org = useOrganization(site.organization_id);
  const update = useUpdateSite(site.id);
  const canMeters = can(PERMISSIONS.meters);
  const canZones = can(PERMISSIONS.zones);
  const canDevices = can(PERMISSIONS.devices);

  const [tab, setTab] = useState<Tab>(canMeters ? "meters" : canZones ? "zones" : "details");
  const [editing, setEditing] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  // Shared by several tabs; React Query de-duplicates the requests.
  const allMeters = useMeters(canMeters ? site.id : null, { limit: MAX_PAGE });
  const zones = useZones(canZones || canMeters ? site.id : null);
  const devices = useDevices({ site_id: site.id, limit: MAX_PAGE }, { enabled: canDevices });

  const meterCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of allMeters.data?.items ?? []) if (m.zone_id && m.is_active) counts.set(m.zone_id, (counts.get(m.zone_id) ?? 0) + 1);
    return counts;
  }, [allMeters.data]);

  const toggleActive = async () => {
    try {
      await update.mutateAsync({ is_active: !site.is_active });
      toast.success(site.is_active ? "Factory deactivated" : "Factory reactivated");
      setConfirmDeactivate(false);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const tabs = [
    ...(canMeters ? [{ value: "meters" as const, label: "Meters", count: allMeters.data?.items.filter((m) => m.is_active).length }] : []),
    ...(canZones ? [{ value: "zones" as const, label: "Zones", count: zones.data ? flattenZones(zones.data).length : undefined }] : []),
    ...(canDevices ? [{ value: "devices" as const, label: "Gateways", count: devices.data?.total }] : []),
    { value: "details" as const, label: "Details" },
  ];

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Companies", href: "/organizations" },
          { label: org.data?.name ?? "…", href: `/organizations/${site.organization_id}` },
          { label: site.name },
        ]}
        title={site.name}
        meta={<ActiveBadge active={site.is_active} />}
        description={site.address ?? undefined}
        actions={
          can(PERMISSIONS.sites) && (
            <>
              <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>
                Edit
              </Button>
              {site.is_active ? (
                <Button variant="secondary" icon={<Pause className="size-4" />} onClick={() => setConfirmDeactivate(true)}>
                  Deactivate
                </Button>
              ) : (
                <Button icon={<Play className="size-4" />} onClick={toggleActive} loading={update.isPending}>
                  Reactivate
                </Button>
              )}
            </>
          )
        }
      />

      <Tabs value={tab} onChange={setTab} tabs={tabs} />

      {tab === "meters" && <MetersTab site={site} devices={devices.data?.items ?? []} />}
      {tab === "zones" && (
        <Panel>
          <ZoneTree siteId={site.id} meterCounts={meterCounts} />
        </Panel>
      )}
      {tab === "devices" && <GatewaysTab site={site} devices={devices} />}
      {tab === "details" && (
        <Panel title="Factory details">
          <DetailList
            items={[
              { label: "Company", value: org.data?.name ?? "…" },
              { label: "Timezone", value: site.timezone },
              { label: "Address", value: site.address ?? "—" },
              {
                label: "Location",
                value:
                  site.latitude !== null && site.longitude !== null ? `${site.latitude}, ${site.longitude}` : "—",
              },
              { label: "Created", value: formatDateTime(site.created_at) },
              { label: "Last changed", value: formatDateTime(site.updated_at) },
            ]}
          />
        </Panel>
      )}

      <SiteDialog open={editing} onOpenChange={setEditing} organizationId={site.organization_id} site={site} />
      <ConfirmDialog
        open={confirmDeactivate}
        onOpenChange={setConfirmDeactivate}
        title={`Deactivate ${site.name}?`}
        description="Its data stays. No new devices can be approved into it while it is inactive."
        confirmLabel="Deactivate factory"
        loading={update.isPending}
        onConfirm={toggleActive}
      />
    </>
  );
}

type MeterFilter = "active" | "inactive" | "all";

function MetersTab({ site, devices }: { site: Site; devices: Device[] }) {
  const [filter, setFilter] = useState<MeterFilter>("active");
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const meters = useMeters(site.id, {
    is_active: filter === "all" ? undefined : filter === "active",
    search: search || undefined,
    limit: MAX_PAGE,
  });
  const zones = useZones(site.id);
  const zoneNames = useMemo(() => new Map(flattenZones(zones.data ?? []).map((z) => [z.id, z.path])), [zones.data]);
  const deviceMap = useMemo(() => new Map(devices.map((d) => [d.id, d])), [devices]);

  return (
    <div className="card">
      <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Segmented<MeterFilter>
            label="Meter status"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "active", label: "Active" },
              { value: "inactive", label: "Deactivated" },
              { value: "all", label: "All" },
            ]}
          />
          <SearchInput value={search} onChange={setSearch} placeholder="Name or serial number" />
        </div>
        <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>
          Add meter
        </Button>
      </div>
      {meters.isPending ? (
        <TableSkeleton cols={6} />
      ) : meters.isError ? (
        <ErrorState error={meters.error} onRetry={() => meters.refetch()} />
      ) : meters.data.items.length === 0 ? (
        <EmptyState
          icon={<Gauge />}
          title={search || filter !== "active" ? "No meters match" : "No meters yet"}
          description="Add the factory's energy meters. They can be wired to a gateway now or later."
          action={
            <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>
              Add meter
            </Button>
          }
        />
      ) : (
        <MetersTable siteId={site.id} meters={meters.data.items} zoneNames={zoneNames} devices={deviceMap} dimmed={meters.isPlaceholderData} />
      )}
      <MeterDialog open={adding} onOpenChange={setAdding} siteId={site.id} />
    </div>
  );
}

function GatewaysTab({ site, devices }: { site: Site; devices: ReturnType<typeof useDevices> }) {
  return (
    <div className="card">
      <div className="flex items-center justify-between gap-4 border-b border-line p-4">
        <p className="text-[13px] text-muted">
          Gateways approved into this factory. New ones are approved from the device page.
        </p>
        <ButtonLink href="/devices" variant="secondary" size="sm">
          Pending devices
        </ButtonLink>
      </div>
      {devices.isPending ? (
        <TableSkeleton cols={4} />
      ) : devices.isError ? (
        <ErrorState error={devices.error} onRetry={() => devices.refetch()} />
      ) : !devices.data?.items.length ? (
        <EmptyState icon={<Cpu />} title="No gateways yet" description={`Approve a pending device into ${site.name} to see it here.`} />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Gateway</Th>
              <Th>Status</Th>
              <Th>Firmware</Th>
              <Th className="text-right">Last seen</Th>
            </tr>
          </thead>
          <tbody>
            {devices.data.items.map((d) => (
              <tr key={d.id} className="hover:bg-sunken/50">
                <Td>
                  <RowLink href={`/devices/${d.id}`}>{d.name ?? d.hardware_id}</RowLink>
                  {d.name && <div className="font-mono text-[12px] text-muted">{d.hardware_id}</div>}
                </Td>
                <Td>
                  <DeviceStatusBadge device={d} />
                </Td>
                <Td className="font-mono text-[12.5px] text-muted">{d.firmware_version ?? "—"}</Td>
                <Td className="text-right text-muted">
                  <Link href={`/devices/${d.id}`} title={formatDateTime(d.last_seen_at)}>
                    {timeAgo(d.last_seen_at)}
                  </Link>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
