"use client";

import { Factory, Pause, Pencil, Play, Plus } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { DeviceStatusBadge } from "@/components/features/devices/device-badges";
import { SiteDialog } from "@/components/features/sites/site-form";
import { useCan } from "@/components/layout/session";
import { ActiveBadge, Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Panel,
  RowLink,
  Skeleton,
  Table,
  TableSkeleton,
  Td,
  Th,
} from "@/components/ui/data";
import { ConfirmDialog } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/api/errors";
import {
  MAX_PAGE,
  useDevices,
  useOrganization,
  useSites,
  useUpdateOrganization,
  useUsers,
} from "@/lib/api/queries";
import { formatDate, pluralize } from "@/lib/format";
import { PERMISSIONS } from "@/lib/permissions";
import { OrganizationDialog } from "./organization-form";

export function OrganizationDetailView() {
  const { organizationId } = useParams<{ organizationId: string }>();
  const { can } = useCan();
  const org = useOrganization(organizationId);
  const sites = useSites(organizationId, { limit: MAX_PAGE });
  const users = useUsers({ organization_id: organizationId, limit: 10 }, can(PERMISSIONS.users));
  const devices = useDevices({ organization_id: organizationId, limit: MAX_PAGE }, { enabled: can(PERMISSIONS.devices) });
  const update = useUpdateOrganization(organizationId);

  const [editing, setEditing] = useState(false);
  const [addingSite, setAddingSite] = useState(false);
  const [confirmSuspend, setConfirmSuspend] = useState(false);

  if (org.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }
  if (org.isError) return <ErrorState error={org.error} onRetry={() => org.refetch()} />;

  const o = org.data;
  const toggleActive = async () => {
    try {
      await update.mutateAsync({ is_active: !o.is_active });
      toast.success(o.is_active ? `${o.name} suspended` : `${o.name} reactivated`);
      setConfirmSuspend(false);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const devicesBySite = new Map<string, number>();
  for (const d of devices.data?.items ?? []) {
    if (d.site_id) devicesBySite.set(d.site_id, (devicesBySite.get(d.site_id) ?? 0) + 1);
  }

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Companies", href: "/organizations" }, { label: o.name }]}
        title={o.name}
        meta={<ActiveBadge active={o.is_active} off="Suspended" />}
        description={
          <>
            <span className="font-mono text-[13px]">{o.slug}</span> · customer since {formatDate(o.created_at)}
          </>
        }
        actions={
          <>
            <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>
              Edit
            </Button>
            {o.is_active ? (
              <Button variant="secondary" icon={<Pause className="size-4" />} onClick={() => setConfirmSuspend(true)}>
                Suspend
              </Button>
            ) : (
              <Button icon={<Play className="size-4" />} onClick={toggleActive} loading={update.isPending}>
                Reactivate
              </Button>
            )}
          </>
        }
      />

      {!o.is_active && (
        <div className="mb-6 rounded-xl border border-warn/25 bg-warn-bg px-4 py-3 text-[13.5px] text-warn">
          This company is suspended. New devices can&apos;t be approved into its factories until it is reactivated.
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel
          title="Factories"
          description="Physical sites of this company. Zones, meters and devices live inside a factory."
          actions={
            can(PERMISSIONS.sites) && (
              <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setAddingSite(true)}>
                Add factory
              </Button>
            )
          }
          bodyClassName=""
        >
          {sites.isPending ? (
            <TableSkeleton rows={3} cols={3} />
          ) : sites.isError ? (
            <ErrorState error={sites.error} onRetry={() => sites.refetch()} compact />
          ) : sites.data.items.length === 0 ? (
            <EmptyState
              compact
              icon={<Factory />}
              title="No factories yet"
              description="Add the first factory, then its zones and meters."
              action={
                can(PERMISSIONS.sites) && (
                  <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setAddingSite(true)}>
                    Add factory
                  </Button>
                )
              }
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Factory</Th>
                  <Th>Timezone</Th>
                  <Th>Devices</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {sites.data.items.map((s) => (
                  <tr key={s.id} className="hover:bg-sunken/50">
                    <Td>
                      <RowLink href={`/sites/${s.id}`}>{s.name}</RowLink>
                      {s.address && <div className="max-w-xs truncate text-[12.5px] text-muted">{s.address}</div>}
                    </Td>
                    <Td className="text-muted">{s.timezone}</Td>
                    <Td className="num text-muted">{devices.data ? (devicesBySite.get(s.id) ?? 0) : "—"}</Td>
                    <Td>
                      <ActiveBadge active={s.is_active} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Panel>

        <div className="space-y-6">
          {can(PERMISSIONS.devices) && (
            <Panel
              title="Devices"
              description={devices.data ? pluralize(devices.data.total, "gateway") : undefined}
              actions={
                <Link href="/devices" className="text-[13px] font-medium text-brand hover:underline">
                  All devices
                </Link>
              }
              bodyClassName=""
            >
              {devices.isPending ? (
                <TableSkeleton rows={2} cols={2} />
              ) : devices.data?.items.length ? (
                <ul className="divide-y divide-line">
                  {devices.data.items.slice(0, 8).map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                      <Link href={`/devices/${d.id}`} className="min-w-0 truncate hover:text-brand">
                        <span className="font-medium">{d.name ?? "Unnamed"}</span>{" "}
                        <span className="font-mono text-[12px] text-muted">{d.hardware_id}</span>
                      </Link>
                      <DeviceStatusBadge device={d} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-5 py-4 text-[13px] text-muted">No devices approved into this company yet.</p>
              )}
            </Panel>
          )}

          {can(PERMISSIONS.users) && (
            <Panel
              title="People"
              description="Accounts with a role in this company."
              actions={
                <Link href={`/users?organization=${o.id}`} className="text-[13px] font-medium text-brand hover:underline">
                  Manage
                </Link>
              }
              bodyClassName=""
            >
              {users.isPending ? (
                <TableSkeleton rows={2} cols={2} />
              ) : users.data?.items.length ? (
                <ul className="divide-y divide-line">
                  {users.data.items.map((u) => (
                    <li key={u.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                      <Link href={`/users/${u.id}`} className="min-w-0 hover:text-brand">
                        <span className="block truncate font-medium">{u.full_name}</span>
                        <span className="block truncate text-[12px] text-muted">{u.email}</span>
                      </Link>
                      <div className="flex flex-wrap justify-end gap-1">
                        {u.roles
                          .filter((r) => r.organization_id === o.id)
                          .map((r) => (
                            <Badge key={r.id} tone="brand">{r.role_name}</Badge>
                          ))}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-5 py-4 text-[13px] text-muted">No one has a role in this company yet.</p>
              )}
            </Panel>
          )}
        </div>
      </div>

      <OrganizationDialog open={editing} onOpenChange={setEditing} organization={o} />
      <SiteDialog open={addingSite} onOpenChange={setAddingSite} organizationId={o.id} />
      <ConfirmDialog
        open={confirmSuspend}
        onOpenChange={setConfirmSuspend}
        title={`Suspend ${o.name}?`}
        description="The company and its data stay. You can reactivate it at any time."
        confirmLabel="Suspend company"
        loading={update.isPending}
        onConfirm={toggleActive}
      >
        <p className="text-muted">
          While it is suspended, no devices can be approved into its factories.
        </p>
      </ConfirmDialog>
    </>
  );
}
