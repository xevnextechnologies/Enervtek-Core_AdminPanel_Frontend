"use client";

import { CheckCircle2, Gauge } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { DetailList, EmptyState, ErrorState, Panel, Segmented, Skeleton, Table, Td, Th } from "@/components/ui/data";
import { Sparkline } from "@/components/ui/sparkline";
import { useDeviceHealth } from "@/lib/api/queries";
import type { Device, MeterHealth } from "@/lib/api/types";
import { formatDateTime, pluralize, timeAgo } from "@/lib/format";
import { formatBytes, formatUptime, quarantineReason, signalQuality } from "@/lib/monitoring";
import { FlagGuideButton } from "./flag-guide";
import { IssueList } from "./monitoring-parts";

type Range = "24" | "168";

/** The device page's health section: issues, vitals, trends and each meter's state. */
export function DeviceHealthPanel({ device }: { device: Device }) {
  const [range, setRange] = useState<Range>("24");
  const hours = Number(range);
  const query = useDeviceHealth(device.id, hours);

  return (
    <Panel
      title="Health"
      description="From the reports the gateway sends with every upload."
      actions={
        <Segmented<Range>
          label="History"
          value={range}
          onChange={setRange}
          options={[
            { value: "24", label: "24 h" },
            { value: "168", label: "7 days" },
          ]}
        />
      }
    >
      {query.isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} compact />
      ) : (
        <HealthBody data={query.data} hours={hours} />
      )}
    </Panel>
  );
}

function HealthBody({ data, hours }: { data: NonNullable<ReturnType<typeof useDeviceHealth>["data"]>; hours: number }) {
  const g = data.gateway;
  const signal = signalQuality(g.rssi_dbm);
  // The charts end at the newest data point and cover the chosen period before it.
  const end = Math.max(
    g.report_at ? new Date(g.report_at).getTime() : 0,
    ...data.history.map((p) => new Date(p.time).getTime()),
  );
  const from = end - hours * 3600_000;
  const points = (pick: (p: (typeof data.history)[number]) => number | null) =>
    data.history.map((p) => ({ t: new Date(p.time).getTime(), v: pick(p) }));
  const quarantine = Object.entries(data.quarantine);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        {g.issues.length === 0 ? (
          <p className="flex items-center gap-2 text-[13.5px] text-ok">
            <CheckCircle2 className="size-4" /> No issues.
          </p>
        ) : (
          <IssueList issues={g.issues} />
        )}
        <div className="shrink-0">
          <FlagGuideButton />
        </div>
      </div>

      <DetailList
        columns={3}
        items={[
          {
            label: "Wi-Fi signal",
            value: g.rssi_dbm === null ? "— (Ethernet or no report)" : <><Badge tone={signal.tone}>{signal.label}</Badge> <span className="num">{g.rssi_dbm} dBm</span></>,
          },
          { label: "Free memory", value: formatBytes(g.free_heap_bytes) },
          { label: "Buffered readings", value: g.buffered_readings?.toLocaleString() ?? "—" },
          { label: "Uptime", value: formatUptime(g.uptime_s) },
          { label: "Restarts (24 h)", value: <span className="num">{g.restarts_24h}</span> },
          {
            label: "Latest report",
            value: g.report_at ? <span title={formatDateTime(g.report_at)}>{timeAgo(g.report_at)}</span> : "None in 24 h",
          },
        ]}
      />

      {data.history.length > 0 ? (
        <div className="grid gap-5 sm:grid-cols-3">
          <Sparkline
            label="Buffered readings"
            points={points((p) => p.buffered_readings)}
            from={from}
            to={end}
            format={(v) => Math.round(v).toLocaleString()}
          />
          <Sparkline
            label="Wi-Fi signal (dBm)"
            points={points((p) => p.rssi_dbm)}
            from={from}
            to={end}
            format={(v) => `${Math.round(v)}`}
            threshold={data.history.some((p) => p.rssi_dbm !== null) ? -80 : undefined}
          />
          <Sparkline
            label="Free memory"
            points={points((p) => p.free_heap_bytes)}
            from={from}
            to={end}
            format={(v) => formatBytes(v)}
            threshold={32 * 1024}
          />
        </div>
      ) : (
        <p className="text-[13px] text-muted">No health reports in this period.</p>
      )}

      <div>
        <h3 className="mb-2 text-[13.5px] font-semibold">Meters on the bus</h3>
        <MeterHealthTable meters={data.meters} reportAt={data.meter_report_at} />
      </div>

      {quarantine.length > 0 && (
        <div className="rounded-lg border border-warn/25 bg-warn-bg px-4 py-3 text-[13px] text-warn">
          <p className="font-medium">Data from this gateway in quarantine</p>
          <ul className="mt-1 space-y-0.5">
            {quarantine.map(([reason, count]) => (
              <li key={reason}>
                {pluralize(count, "item")}: {quarantineReason(reason).label}. {quarantineReason(reason).fix}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function MeterHealthTable({ meters, reportAt }: { meters: MeterHealth[]; reportAt: string | null }) {
  if (meters.length === 0) {
    return <EmptyState compact icon={<Gauge />} title="No meters" description="Link meters to this gateway (above) to read them." />;
  }
  return (
    <div className="overflow-hidden rounded-lg border border-line">
      <Table>
        <thead>
          <tr>
            <Th>Slave ID</Th>
            <Th>Meter</Th>
            <Th>Last read</Th>
            <Th className="text-right">Errors since start</Th>
            <Th>Last error</Th>
          </tr>
        </thead>
        <tbody>
          {meters.map((m) => (
            <tr key={m.slave_id}>
              <Td className="num">{m.slave_id}</Td>
              <Td>{m.meter_id ? (m.name ?? <span className="text-muted italic">Unnamed</span>) : <span className="text-muted">Not linked any more</span>}</Td>
              <Td>
                {m.ok === true && <Badge tone="ok" dot>Answering</Badge>}
                {m.ok === false && <Badge tone="danger" dot>Not answering</Badge>}
                {m.ok === null && <Badge tone="neutral">{reportAt ? "Not read yet" : "No report"}</Badge>}
              </Td>
              <Td className="num text-right">{m.error_count?.toLocaleString() ?? "—"}</Td>
              <Td className="max-w-64 truncate text-[12.5px] text-muted" >
                <span title={m.last_error ?? undefined}>{m.last_error ?? "—"}</span>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {reportAt && (
        <p className="border-t border-line px-4 py-2 text-[11.5px] text-faint">Reported {timeAgo(reportAt)} · {formatDateTime(reportAt)}</p>
      )}
    </div>
  );
}
