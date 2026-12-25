"use client";

import { Activity, AlertTriangle, ArrowRight, Building2, CheckCircle2, Cpu, Gauge, Radio, Users } from "lucide-react";
import Link from "next/link";
import { FlagGuideButton } from "@/components/features/monitoring/flag-guide";
import { NeedsAttention } from "@/components/features/monitoring/monitoring-parts";
import { useCan, useMe } from "@/components/layout/session";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, ErrorState, PageHeader, Panel, StatCard, TableSkeleton } from "@/components/ui/data";
import { useDevices, useMeterModels, useMonitoring, useOrganizations, useUsers } from "@/lib/api/queries";
import { timeAgo } from "@/lib/format";
import { intakeVerdict } from "@/lib/monitoring";
import { PERMISSIONS } from "@/lib/permissions";

function Count({ value, loading }: { value: number | undefined; loading: boolean }) {
  if (loading) return <span className="inline-block h-7 w-12 animate-pulse rounded bg-sunken align-middle" />;
  return <>{value?.toLocaleString() ?? "—"}</>;
}

/** The order things are set up in, from enervtek-core's hardware-flow.md. */
const SETUP_STEPS = [
  { title: "Describe the meter model", text: "Once per product: its Modbus register map.", href: "/meter-models" },
  { title: "Add the company and factory", text: "Then its zones, e.g. “Weaving Hall”.", href: "/organizations" },
  { title: "Add the meters", text: "Model, phase type and CT/PT ratios. No device needed yet.", href: "/organizations" },
  { title: "Approve the gateway", text: "The ESP32 registers itself and waits as pending.", href: "/devices" },
  { title: "Link meters to the gateway", text: "Pick the device and each meter’s slave ID.", href: "/devices" },
];

export function DashboardView() {
  const me = useMe();
  const { can, platformWide } = useCan();
  const canOrgs = can(PERMISSIONS.organizations);
  const canDevices = can(PERMISSIONS.devices);
  const canModels = can(PERMISSIONS.meterModels);
  const canUsers = can(PERMISSIONS.users);

  const orgs = useOrganizations({ limit: 1 }, canOrgs);
  const pending = useDevices({ status: "pending", limit: 5 }, { enabled: canDevices, refetchInterval: 30_000 });
  const active = useDevices({ status: "active", limit: 1 }, { enabled: canDevices });
  const disabled = useDevices({ status: "disabled", limit: 1 }, { enabled: canDevices });
  const models = useMeterModels({ limit: 1 }, canModels);
  const users = useUsers({ limit: 1 }, canUsers);
  const monitoring = useMonitoring(canDevices);
  const health = monitoring.data;
  const attention = health ? health.devices.critical + health.devices.warning : undefined;
  const intake = health?.ingest && platformWide(PERMISSIONS.devices) ? intakeVerdict(health.ingest) : null;

  const firstName = me.full_name.split(" ")[0];

  return (
    <>
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description="Here's what needs attention across the platform."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {canDevices && (
          <StatCard
            label="Awaiting approval"
            value={<Count value={pending.data?.total} loading={pending.isPending} />}
            hint="Gateways that registered themselves"
            href="/devices"
            tone={pending.data?.total ? "warn" : undefined}
            icon={<Cpu />}
          />
        )}
        {canDevices && (
          <StatCard
            label="Active devices"
            value={<Count value={active.data?.total} loading={active.isPending} />}
            hint={
              disabled.data?.total
                ? `${disabled.data.total} disabled`
                : "Sending readings over MQTT"
            }
            href="/devices"
            tone="brand"
            icon={<Cpu />}
          />
        )}
        {canOrgs && (
          <StatCard
            label="Companies"
            value={<Count value={orgs.data?.total} loading={orgs.isPending} />}
            hint="Customers on the platform"
            href="/organizations"
            icon={<Building2 />}
          />
        )}
        {canModels && (
          <StatCard
            label="Meter models"
            value={<Count value={models.data?.total} loading={models.isPending} />}
            hint="Shared register maps"
            href="/meter-models"
            icon={<Gauge />}
          />
        )}
        {canUsers && !canModels && (
          <StatCard
            label="Users"
            value={<Count value={users.data?.total} loading={users.isPending} />}
            href="/users"
            icon={<Users />}
          />
        )}
      </div>

      {canDevices && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <StatCard
            label="Gateways online"
            value={
              monitoring.isPending ? (
                <Count value={undefined} loading />
              ) : (
                <>
                  {health?.devices.online ?? "—"}
                  <span className="text-[16px] font-semibold text-faint"> / {health?.devices.active ?? "—"}</span>
                </>
              )
            }
            hint={health ? `${health.devices.late} late · ${health.devices.offline} offline` : "Active gateways sending data"}
            href="/monitoring"
            tone="brand"
            icon={<Activity />}
          />
          <StatCard
            label="Need attention"
            value={<Count value={attention} loading={monitoring.isPending} />}
            hint={health ? `${health.devices.critical} critical · ${health.devices.warning} warnings` : "Gateways with problems"}
            href="/monitoring"
            tone={attention ? "warn" : undefined}
            icon={<AlertTriangle />}
          />
          {intake && (
            <StatCard
              label="Data intake"
              value={<span className="text-[20px]">{intake.percent === null ? "—" : `${intake.percent}%`}</span>}
              hint={intake.title}
              href="/monitoring"
              tone={intake.tone === "ok" ? "brand" : intake.tone === "neutral" ? undefined : "warn"}
              icon={<Radio />}
            />
          )}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {canDevices ? (
          <div className="min-w-0 space-y-6">
          <Panel
            title="Devices waiting for approval"
            description="A new ESP32 shows up here after its first boot. Approve it into a factory to let it send readings."
            actions={<ButtonLink href="/devices" variant="secondary" size="sm">All devices</ButtonLink>}
            bodyClassName=""
          >
            {pending.isPending ? (
              <TableSkeleton rows={3} cols={3} />
            ) : pending.isError ? (
              <ErrorState error={pending.error} onRetry={() => pending.refetch()} compact />
            ) : pending.data.items.length === 0 ? (
              <EmptyState
                compact
                icon={<CheckCircle2 />}
                title="Nothing waiting"
                description="When a technician powers on a new gateway, it appears here within seconds."
              />
            ) : (
              <ul className="divide-y divide-line">
                {pending.data.items.map((d) => (
                  <li key={d.id}>
                    <Link href={`/devices/${d.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-sunken/60">
                      <span className="grid size-9 place-items-center rounded-lg bg-warn-bg text-warn">
                        <Cpu className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-mono text-[13px] font-medium">{d.hardware_id}</span>
                        <span className="block text-[12.5px] text-muted">
                          Registered {timeAgo(d.registered_at)}
                          {d.firmware_version && ` · firmware ${d.firmware_version}`}
                        </span>
                      </span>
                      {d.has_key ? (
                        <Badge tone="warn" dot pulse>Pending</Badge>
                      ) : (
                        <Badge tone="neutral">Key reset</Badge>
                      )}
                      <ArrowRight className="size-4 text-faint" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel
            title="Gateways needing attention"
            description="Offline gateways, meters not answering, failed updates and more."
            actions={
              <>
                <FlagGuideButton label="Flags" />
                <ButtonLink href="/monitoring" variant="secondary" size="sm">Monitoring</ButtonLink>
              </>
            }
            bodyClassName=""
          >
            {monitoring.isPending ? (
              <TableSkeleton rows={3} cols={3} />
            ) : monitoring.isError ? (
              <ErrorState error={monitoring.error} onRetry={() => monitoring.refetch()} compact />
            ) : (
              <NeedsAttention gateways={monitoring.data.gateways} limit={5} />
            )}
          </Panel>
          </div>
        ) : (
          <div />
        )}

        <Panel title="Setting up a new factory" description="The usual order, from the hardware guide.">
          <ol className="space-y-4">
            {SETUP_STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-3">
                <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-brand text-[12px] font-bold text-white">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <Link href={step.href} className="text-[13.5px] font-medium hover:text-brand">
                    {step.title}
                  </Link>
                  <p className="text-[12.5px] text-muted">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </>
  );
}
