"use client";

import { AlertCircle, Copy, FileJson, ListPlus, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useParameters } from "@/lib/api/queries";
import { DATA_TYPES, RATIOS, REGISTER_WIDTH, type Parameter } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import {
  defaultRatio,
  emptyRow,
  nextAddress,
  phaseSupport,
  THREE_PHASE_REQUIRED,
  type Problem,
  type RegisterRow,
} from "./register-map";
import { rowsToJson, type ImportedDetails } from "./register-json";
import { RegisterJsonImport } from "./register-json-import";

const CATEGORY_LABELS: Record<string, string> = {
  voltage: "Voltage",
  current: "Current",
  power: "Power",
  power_factor: "Power factor",
  frequency: "Frequency",
  energy: "Energy",
  demand: "Demand",
  max_demand: "Maximum demand",
  min_max: "Minimum / maximum",
  phase_angle: "Phase angle",
  harmonics: "Harmonics",
  unbalance: "Unbalance and sequence",
  quality: "Power quality",
  meter: "Meter",
};

const CELL =
  "h-8 w-full rounded-md border border-transparent bg-transparent px-2 text-[13px] outline-none hover:border-line focus:border-brand focus:bg-panel focus:ring-2 focus:ring-brand/15 aria-invalid:border-danger/60";

function ParameterSelect({ value, onChange, parameters, taken, invalid }: { value: string; onChange: (code: string) => void; parameters: Parameter[]; taken: Set<string>; invalid: boolean }) {
  const groups = useMemo(() => {
    const out = new Map<string, Parameter[]>();
    for (const p of parameters) out.set(p.category, [...(out.get(p.category) ?? []), p]);
    return [...out.entries()];
  }, [parameters]);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={cn(CELL, "font-mono")} aria-label="Parameter" aria-invalid={invalid || undefined}>
      <option value="">Choose…</option>
      {groups.map(([category, params]) => (
        <optgroup key={category} label={CATEGORY_LABELS[category] ?? category}>
          {params.map((p) => (
            <option key={p.code} value={p.code} disabled={taken.has(p.code) && p.code !== value}>
              {p.code} · {p.name}
              {p.unit ? ` (${p.unit})` : ""}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

export function RegisterMapEditor({
  rows,
  onChange,
  problems,
  readOnly,
  onImportDetails,
}: {
  rows: RegisterRow[];
  onChange: (rows: RegisterRow[]) => void;
  problems: Problem[];
  readOnly?: boolean;
  /** New models only: details (manufacturer, model, …) found in imported JSON. */
  onImportDetails?: (details: ImportedDetails) => void;
}) {
  const [importing, setImporting] = useState(false);
  const parameters = useParameters();
  const params = useMemo(() => parameters.data ?? [], [parameters.data]);
  const byCode = useMemo(() => new Map(params.map((p) => [p.code, p])), [params]);
  const taken = useMemo(() => new Set(rows.map((r) => r.parameter_code)), [rows]);
  const rowProblems = useMemo(() => {
    const m = new Map<number, string[]>();
    for (const p of problems) if (p.index !== undefined) m.set(p.index, [...(m.get(p.index) ?? []), p.message]);
    return m;
  }, [problems]);
  const generalProblems = problems.filter((p) => p.index === undefined);
  const support = phaseSupport(rows);

  const set = (i: number, patch: Partial<RegisterRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const addRow = () => onChange([...rows, emptyRow(undefined, nextAddress(rows))]);
  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(rowsToJson(rows));
      toast.success("Register map copied as JSON");
    } catch {
      toast.error("Couldn't copy: the browser blocked the clipboard.");
    }
  };
  const addRequired = () => {
    const missing = THREE_PHASE_REQUIRED.filter((c) => !taken.has(c));
    let next = [...rows];
    for (const code of missing) next = [...next, emptyRow(byCode.get(code), nextAddress(next))];
    onChange(next);
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
          <span className="num">{rows.length} register{rows.length === 1 ? "" : "s"}</span>
          {support === "three" && <Badge tone="ok">Single- and three-phase meters</Badge>}
          {support === "single" && <Badge tone="info">Single-phase meters only</Badge>}
          {support === "none" && <Badge tone="warn">Missing ua / ia</Badge>}
        </div>
        <div className="flex flex-wrap gap-2">
          {rows.length > 0 && (
            <Button size="sm" variant="ghost" icon={<Copy className="size-4" />} onClick={copyJson}>
              Copy JSON
            </Button>
          )}
          {!readOnly && (
            <Button size="sm" variant="secondary" icon={<FileJson className="size-4" />} onClick={() => setImporting(true)}>
              Import JSON
            </Button>
          )}
          {!readOnly && (
            <>
            {THREE_PHASE_REQUIRED.some((c) => !taken.has(c)) && (
              <Button size="sm" variant="secondary" icon={<ListPlus className="size-4" />} onClick={addRequired} disabled={!params.length}>
                Add required voltages &amp; currents
              </Button>
            )}
            <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={addRow}>
              Add register
            </Button>
            </>
          )}
        </div>
      </div>

      {!readOnly && (
        <RegisterJsonImport open={importing} onOpenChange={setImporting} rows={rows} onImport={onChange} onDetails={onImportDetails} />
      )}

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[960px] border-collapse text-[13px]">
          <thead className="bg-sunken/60 text-left text-[11px] font-semibold tracking-wide text-muted uppercase">
            <tr>
              <th className="w-10 px-3 py-2">#</th>
              <th className="px-2 py-2">Parameter</th>
              <th className="w-24 px-2 py-2" title="3 = holding registers, 4 = input registers">Function</th>
              <th className="w-28 px-2 py-2" title="First register, counted from 0">Address</th>
              <th className="w-28 px-2 py-2">Type</th>
              <th className="w-24 px-2 py-2" title="Order of the 16-bit words in multi-register values">Words</th>
              <th className="w-24 px-2 py-2" title="Byte order inside each word">Bytes</th>
              <th className="w-24 px-2 py-2" title="Raw value × scale = real value">Scale</th>
              <th className="w-28 px-2 py-2" title="Multiplied by the meter's transformer ratio">Ratio</th>
              {!readOnly && <th className="w-10 px-2 py-2"><span className="sr-only">Remove</span></th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-muted">
                  No registers yet. Start with <strong>Add required voltages &amp; currents</strong>, using the addresses from the meter&apos;s Modbus manual, or paste the whole map with <strong>Import JSON</strong>.
                </td>
              </tr>
            )}
            {rows.map((r, i) => {
              const errors = rowProblems.get(i);
              const addr = Number(r.address);
              const width = REGISTER_WIDTH[r.data_type];
              return (
                <tr key={r.key} className={cn("border-t border-line align-top", errors && "bg-danger-bg/40")}>
                  <td className="num px-3 py-2 text-faint">{i + 1}</td>
                  <td className="px-2 py-1.5">
                    {readOnly ? (
                      <div className="px-2 py-1.5">
                        <span className="font-mono">{r.parameter_code}</span>{" "}
                        <span className="text-muted">{byCode.get(r.parameter_code)?.name}</span>
                      </div>
                    ) : (
                      <ParameterSelect
                        value={r.parameter_code}
                        parameters={params}
                        taken={taken}
                        invalid={Boolean(errors)}
                        onChange={(code) => set(i, { parameter_code: code, ratio: byCode.has(code) ? defaultRatio(byCode.get(code)) : r.ratio })}
                      />
                    )}
                    {errors && (
                      <ul className="mt-1 space-y-0.5 px-2 text-[12px] text-danger">
                        {errors.map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="px-2 py-1.5">
                    <select disabled={readOnly} value={r.function_code} onChange={(e) => set(i, { function_code: Number(e.target.value) as 3 | 4 })} className={CELL} aria-label="Function code">
                      <option value={3}>3 · holding</option>
                      <option value={4}>4 · input</option>
                    </select>
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      disabled={readOnly}
                      value={r.address}
                      onChange={(e) => set(i, { address: e.target.value.replace(/[^0-9]/g, "").slice(0, 5) })}
                      inputMode="numeric"
                      className={cn(CELL, "num font-mono")}
                      aria-label="Address"
                    />
                    {Number.isInteger(addr) && r.address !== "" && (
                      <div className="num px-2 font-mono text-[11px] text-faint">
                        0x{addr.toString(16).toUpperCase().padStart(4, "0")}
                        {width > 1 && `–${addr + width - 1}`}
                      </div>
                    )}
                  </td>
                  <td className="px-2 py-1.5">
                    <select disabled={readOnly} value={r.data_type} onChange={(e) => set(i, { data_type: e.target.value as RegisterRow["data_type"] })} className={cn(CELL, "font-mono")} aria-label="Data type">
                      {DATA_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-1.5">
                    <select disabled={readOnly || width === 1} value={r.word_order} onChange={(e) => set(i, { word_order: e.target.value as "big" | "little" })} className={CELL} aria-label="Word order">
                      <option value="big">Big</option>
                      <option value="little">Little</option>
                    </select>
                  </td>
                  <td className="px-2 py-1.5">
                    <select disabled={readOnly} value={r.byte_order} onChange={(e) => set(i, { byte_order: e.target.value as "big" | "little" })} className={CELL} aria-label="Byte order">
                      <option value="big">Big</option>
                      <option value="little">Little</option>
                    </select>
                  </td>
                  <td className="px-2 py-1.5">
                    <input disabled={readOnly} value={r.scale} onChange={(e) => set(i, { scale: e.target.value })} inputMode="decimal" className={cn(CELL, "num font-mono")} aria-label="Scale" />
                  </td>
                  <td className="px-2 py-1.5">
                    <select disabled={readOnly} value={r.ratio} onChange={(e) => set(i, { ratio: e.target.value as RegisterRow["ratio"] })} className={CELL} aria-label="Ratio">
                      {Object.entries(RATIOS).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                  </td>
                  {!readOnly && (
                    <td className="px-2 py-1.5">
                      <Button variant="danger-soft" size="icon" aria-label={`Remove register ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}>
                        <Trash2 className="size-4" />
                      </Button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {generalProblems.length > 0 && (
        <div role="alert" className="mt-3 space-y-1 rounded-lg border border-danger/25 bg-danger-bg px-3 py-2 text-[13px] text-danger">
          {generalProblems.map((p) => (
            <p key={p.message} className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              {p.message}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
