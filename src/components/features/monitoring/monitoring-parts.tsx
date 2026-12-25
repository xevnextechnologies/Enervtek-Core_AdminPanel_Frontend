"use client";

import { AlertOctagon, AlertTriangle, ArrowRight, CheckCircle2, Info, Radio } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { CopyText, DetailList, EmptyState, Panel } from "@/components/ui/data";
import type { Connectivity, GatewayHealth, IngestStatus, Issue, QuarantineStatus, Severity } from "@/lib/api/types";
import { formatDateTime, pluralize, timeAgo } from "@/lib/format";
import { CONNECTIVITY_GUIDE, intakeVerdict, issueAction, issueLabel, quarantineReason, SEVERITY } from "@/lib/monitoring";
import { cn } from "@/lib/utils";

const CONNECTIVITY: Record<Connectivity, { label: string; tone: "ok" | "warn" | "danger" | "info" }> = {
  online: { label: "Online", tone: "ok" },
  late: { label: "Late", tone: "warn" },
  offline: { label: "Offline", tone: "danger" },
  never: { label: "Not seen yet", tone: "info" },
};

export function ConnectivityBadge({ state, lastSeen }: { state: Connectivity; lastSeen?: string | null }) {
  const c = CONNECTIVITY[state];
  return (
    <span
      title={[
        CONNECTIVITY_GUIDE[state].meaning,
        lastSeen ? `Last data ${timeAgo(lastSeen)} · ${formatDateTime(lastSeen)}` : null,
      ]
        .filter(Boolean)
        .join("\n")}
    >
      <Badge tone={c.tone} dot pulse={state === "online"}>{c.label}</Badge>
    </span>
  );
}

const SEVERITY_ICON: Record<Severity, typeof Info> = { critical: AlertOctagon, warning: AlertTriangle, info: Info };

export function SeverityBadge({ severity }: { severity: Severity | null }) {
  if (!severity) return <Badge tone="ok">Healthy</Badge>;
  return <Badge tone={SEVERITY[severity].tone}>{SEVERITY[severity].label}</Badge>;
}

/** Issue chips for tables: the short labels, the message on hover. */
export function IssueChips({ issues, max = 3 }: { issues: Issue[]; max?: number }) {
  const shown = issues.filter((i) => i.severity !== "info").slice(0, max);
  const rest = issues.filter((i) => i.severity !== "info").length - shown.length;
  if (shown.length === 0) return <span className="text-[12.5px] text-faint">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {shown.map((i) => (
        <span key={i.code} title={`${i.message}\n\nWhat to do: ${issueAction(i.code)}`.trim()} className="cursor-help">
          <Badge tone={SEVERITY[i.severity].tone}>{issueLabel(i.code)}</Badge>
        </span>
      ))}
      {rest > 0 && <Badge tone="neutral">+{rest}</Badge>}
    </div>
  );
}

/** Each issue with its explanation (device page, attention list). */
export function IssueList({ issues, compact }: { issues: Issue[]; compact?: boolean }) {
  return (
    <ul className={cn("space-y-2", compact && "space-y-1.5")}>
      {issues.map((i) => {
        const Icon = SEVERITY_ICON[i.severity];
        return (
          <li key={i.code} className="flex items-start gap-2.5 text-[13px]">
            <Icon
              className={cn(
                "mt-0.5 size-4 shrink-0",
                i.severity === "critical" && "text-danger",
                i.severity === "warning" && "text-warn",
                i.severity === "info" && "text-info",
              )}
              aria-label={SEVERITY[i.severity].label}
            />
            <span className="min-w-0">
              <span className="font-medium">{issueLabel(i.code)}</span>
              <span className="text-muted"> · {i.message}</span>
              {issueAction(i.code) && (
                <span className={cn("block text-muted", compact ? "text-[12px]" : "mt-0.5 text-[12.5px]")}>
                  <span className="font-medium text-fg">What to do: </span>
                  {issueAction(i.code)}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Gateways with critical or warning issues, worst first. */
export function NeedsAttention({ gateways, limit }: { gateways: GatewayHealth[]; limit?: number }) {
  const list = gateways.filter((g) => g.severity === "critical" || g.severity === "warning");
  const shown = limit ? list.slice(0, limit) : list;
  if (list.length === 0) {
    return (
      <EmptyState
        compact
        icon={<CheckCircle2 />}
        title="Nothing needs attention"
        description="Every active gateway is sending, and its meters, signal, memory and buffer look fine."
      />
    );
  }
  return (
    <>
      <ul className="divide-y divide-line">
        {shown.map((g) => (
          <li key={g.id}>
            <Link href={`/devices/${g.id}`} className="flex items-start gap-4 px-5 py-3.5 hover:bg-sunken/60">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-medium">{g.name ?? g.hardware_id}</span>
                  <SeverityBadge severity={g.severity} />
                  {g.site_name && <span className="text-[12.5px] text-muted">{g.site_name}</span>}
                </span>
                <span className="mt-1.5 block">
                  <IssueList issues={g.issues.filter((i) => i.severity !== "info")} compact />
                </span>
              </span>
              <ArrowRight className="mt-1 size-4 shrink-0 text-faint" />
            </Link>
          </li>
        ))}
      </ul>
      {limit && list.length > limit && (
        <div className="border-t border-line px-5 py-3 text-[12.5px]">
          <Link href="/monitoring" className="text-brand hover:underline">
            {pluralize(list.length - limit, "more gateway")} on the Monitoring page
          </Link>
        </div>
      )}
    </>
  );
}

const VERDICT_STYLE = {
  ok: "border-ok/25 bg-ok-bg text-ok",
  warn: "border-warn/25 bg-warn-bg text-warn",
  danger: "border-danger/25 bg-danger-bg text-danger",
  neutral: "border-line bg-sunken text-muted",
  info: "border-info/25 bg-info-bg text-info",
  brand: "border-brand/25 bg-mint text-brand-dark",
} as const;

/** Whether the server receives and stores data right now. */
export function IntakePanel({ ingest }: { ingest: IngestStatus }) {
  const v = intakeVerdict(ingest);
  const reconnects = Math.max(0, ingest.consumer.sessions - 1);
  return (
    <Panel
      title="Data intake"
      description="Whether the server is receiving and storing readings right now. The deploy health check only shows that the server and database run; this shows that data actually arrives."
    >
      <div className={cn("mb-5 flex items-start gap-3 rounded-lg border px-4 py-3", VERDICT_STYLE[v.tone])}>
        <Radio className="mt-0.5 size-4 shrink-0" />
        <div>
          <p className="text-[14px] font-semibold">{v.title}</p>
          <p className="mt-0.5 text-[13px] opacity-90">{v.detail}</p>
        </div>
      </div>
      {v.percent !== null && (
        <div className="mb-5">
          <div className="flex justify-between text-[12.5px] text-muted">
            <span>Readings stored in the last hour</span>
            <span className="num">
              {ingest.readings_in_window.toLocaleString()} of {ingest.expected_in_window.toLocaleString()} expected
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuenow={v.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Readings stored of expected">
            <div
              className={cn("h-full rounded-full", v.tone === "danger" ? "bg-danger" : v.tone === "warn" ? "bg-warn" : "bg-brand")}
              style={{ width: `${v.percent}%` }}
            />
          </div>
          <p className="mt-1 text-[11.5px] text-faint">
            Readings timestamped {formatDateTime(ingest.window_start)} – {formatDateTime(ingest.window_end)}. The last 5 minutes are left out: they may still be on their way.
          </p>
        </div>
      )}
      <DetailList
        columns={3}
        items={[
          {
            label: "Broker connection",
            value: !ingest.consumer.enabled ? (
              <Badge tone="neutral">Off on this server</Badge>
            ) : ingest.consumer.subscribed ? (
              <Badge tone="ok" dot pulse>Connected</Badge>
            ) : (
              <Badge tone="danger" dot>Disconnected</Badge>
            ),
          },
          {
            label: "Last reading stored",
            value: ingest.last_reading_received_at
              ? <span title={formatDateTime(ingest.last_reading_received_at)}>{timeAgo(ingest.last_reading_received_at)}</span>
              : "None today",
          },
          {
            label: "Reconnects since start",
            value: ingest.consumer.enabled ? <span className="num">{reconnects}</span> : "—",
          },
        ]}
      />
    </Panel>
  );
}

/** Data the server couldn't store normally, kept for replay (never dropped). */
export function QuarantinePanel({ quarantine }: { quarantine: QuarantineStatus }) {
  return (
    <Panel
      title="Quarantine"
      description="Data the server refused or failed on is kept here instead of being dropped. Fix the cause, then replay it."
      actions={
        quarantine.unresolved > 0 ? (
          <Badge tone="warn">{quarantine.unresolved.toLocaleString()} unresolved</Badge>
        ) : (
          <Badge tone="ok">Empty</Badge>
        )
      }
      bodyClassName=""
    >
      {quarantine.by_reason.length === 0 ? (
        <EmptyState compact icon={<CheckCircle2 />} title="Nothing in quarantine" description="Every reading that arrived was stored." />
      ) : (
        <ul className="divide-y divide-line">
          {quarantine.by_reason.map((r) => {
            const info = quarantineReason(r.reason);
            return (
              <li key={r.reason} className="flex items-start justify-between gap-4 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-medium">{info.label}</p>
                  {info.fix && <p className="mt-0.5 text-[12.5px] text-muted">{info.fix}</p>}
                  <p className="mt-0.5 text-[11.5px] text-faint">
                    <code>{r.reason}</code> · last {timeAgo(r.last_received_at)}
                  </p>
                </div>
                <span className="num shrink-0 text-[15px] font-semibold">{r.count.toLocaleString()}</span>
              </li>
            );
          })}
        </ul>
      )}
      <div className="border-t border-line px-5 py-3 text-[12.5px] text-muted">
        <p>{pluralize(quarantine.received_24h, "item")} quarantined in the last 24 hours. Inspect and replay on the server:</p>
        <div className="mt-1.5 flex flex-col gap-1 font-mono text-[12px]">
          <CopyText value="docker compose exec core enervtek-core quarantine-summary" />
          <CopyText value="docker compose exec core enervtek-core quarantine-replay --reason REASON --dry-run" />
        </div>
      </div>
    </Panel>
  );
}
