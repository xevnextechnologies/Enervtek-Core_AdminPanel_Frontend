"use client";

import { CircleHelp } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { Severity } from "@/lib/api/types";
import { UPDATE_GUIDE } from "@/lib/firmware";
import { CONNECTIVITY_GUIDE, ISSUE_GUIDE, SEVERITY, VALUE_GUIDE } from "@/lib/monitoring";

const SEVERITY_TONE: Record<string, "danger" | "warn" | "info"> = {
  Critical: "danger",
  Warning: "warn",
  Info: "info",
};

function Section({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-[14px] font-semibold">{title}</h3>
      {intro && <p className="mt-0.5 text-[12.5px] text-muted">{intro}</p>}
      <dl className="mt-3 divide-y divide-line rounded-lg border border-line">{children}</dl>
    </section>
  );
}

function Row({ flag, meaning, action }: { flag: React.ReactNode; meaning: string; action?: string }) {
  return (
    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-4">
      <dt className="flex flex-wrap items-start gap-1.5">{flag}</dt>
      <dd className="text-[13px]">
        <p>{meaning}</p>
        {action && (
          <p className="mt-1 text-muted">
            <span className="font-medium text-fg">What to do: </span>
            {action}
          </p>
        )}
      </dd>
    </div>
  );
}

/** What every flag on the monitoring, device and firmware screens means. */
export function FlagGuide() {
  return (
    <div className="space-y-7">
      <Section title="Severity" intro="Every issue has one. A gateway's overall state is its worst issue.">
        {(Object.keys(SEVERITY) as Severity[]).map((s) => (
          <Row key={s} flag={<Badge tone={SEVERITY[s].tone}>{SEVERITY[s].label}</Badge>} meaning={SEVERITY[s].meaning} />
        ))}
        <Row flag={<Badge tone="ok">Healthy</Badge>} meaning="No critical issue and no warning." />
      </Section>

      <Section title="Connection" intro="Whether the gateway is sending data, judged against its own upload interval.">
        <Row flag={<Badge tone="ok" dot>Online</Badge>} meaning={CONNECTIVITY_GUIDE.online.meaning} action={CONNECTIVITY_GUIDE.online.action} />
        <Row flag={<Badge tone="warn" dot>Late</Badge>} meaning={CONNECTIVITY_GUIDE.late.meaning} action={CONNECTIVITY_GUIDE.late.action} />
        <Row flag={<Badge tone="danger" dot>Offline</Badge>} meaning={CONNECTIVITY_GUIDE.offline.meaning} action={CONNECTIVITY_GUIDE.offline.action} />
        <Row flag={<Badge tone="info" dot>Not seen yet</Badge>} meaning={CONNECTIVITY_GUIDE.never.meaning} action={CONNECTIVITY_GUIDE.never.action} />
      </Section>

      <Section title="Issues" intro="The flags in the Issues and Health columns. Hover a flag in a table for its details on that gateway.">
        {Object.entries(ISSUE_GUIDE).map(([code, help]) => (
          <Row
            key={code}
            flag={
              <>
                <Badge tone={SEVERITY_TONE[help.severity.split(",")[0]] ?? "warn"}>{help.label}</Badge>
                <span className="w-full text-[11.5px] text-faint">{help.severity}</span>
              </>
            }
            meaning={help.meaning}
            action={help.action}
          />
        ))}
      </Section>

      <Section title="Values in the gateway table" intro="Taken from the health report a gateway sends with every upload.">
        {VALUE_GUIDE.map((v) => (
          <Row key={v.label} flag={<span className="text-[13px] font-medium">{v.label}</span>} meaning={v.meaning} action={v.action} />
        ))}
      </Section>

      <Section title="Firmware update" intro="The update badges, in the order an update goes through them.">
        {UPDATE_GUIDE.map((u) => (
          <Row key={u.label} flag={<Badge tone={u.tone}>{u.label}</Badge>} meaning={u.meaning} />
        ))}
      </Section>
    </div>
  );
}

/** A button that opens the guide; put it next to anything showing flags. */
export function FlagGuideButton({ label = "What do the flags mean?" }: { label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" icon={<CircleHelp className="size-4" />} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        size="xl"
        title="What the flags mean"
        description="Every badge on the Monitoring, Devices, device and Firmware pages, what it means and what to do."
      >
        <FlagGuide />
      </Dialog>
    </>
  );
}
