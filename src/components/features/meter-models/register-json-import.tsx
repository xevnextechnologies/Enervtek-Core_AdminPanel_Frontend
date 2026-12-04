"use client";

import { CheckCircle2, FileJson, Upload } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormError, Textarea } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import type { RegisterRow } from "./register-map";
import {
  MAX_IMPORT_CHARS,
  parseRegisterJson,
  registersToRows,
  type ImportedDetails,
} from "./register-json";

const EXAMPLE = `[
  { "parameter_code": "ua", "address": 37, "data_type": "int16", "scale": 0.1, "ratio": "pt" },
  { "parameter_code": "ia", "address": 40, "data_type": "int16", "scale": 0.001, "ratio": "ct" },
  { "parameter_code": "pos_ept", "address": 92, "data_type": "uint32", "scale": 0.1 }
]`;

type Mode = "replace" | "append";

/**
 * Paste (or load from a file) a register map as JSON, instead of typing it row by row.
 * The rows land in the editor; nothing is saved until the person saves the model.
 */
export function RegisterJsonImport({
  open,
  onOpenChange,
  rows,
  onImport,
  onDetails,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rows: RegisterRow[];
  onImport: (rows: RegisterRow[]) => void;
  /** When given (new models), manufacturer, model etc. in the JSON fill the form too. */
  onDetails?: (details: ImportedDetails) => void;
}) {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<Mode>("replace");
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const result = useMemo(() => (text.trim() ? parseRegisterJson(text) : null), [text]);
  const detailNames = result?.ok && onDetails ? Object.keys(result.details) : [];

  const close = (next: boolean) => {
    if (!next) {
      setText("");
      setFileError(null);
      setMode("replace");
    }
    onOpenChange(next);
  };

  const apply = () => {
    if (!result?.ok) return;
    const imported = registersToRows(result.registers);
    onImport(mode === "append" ? [...rows, ...imported] : imported);
    if (onDetails && detailNames.length) onDetails(result.details);
    close(false);
  };

  const loadFile = async (file: File | undefined) => {
    setFileError(null);
    if (!file) return;
    if (file.size > MAX_IMPORT_CHARS) {
      setFileError("That file is too large for a register map.");
      return;
    }
    setText(await file.text());
  };

  return (
    <Dialog
      open={open}
      onOpenChange={close}
      size="lg"
      title="Import register map from JSON"
      description="Paste the registers in the same format as the enervtek-core API. You can review and change every row before saving."
      footer={
        <>
          <Button variant="secondary" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button onClick={apply} disabled={!result?.ok} icon={<FileJson className="size-4" />}>
            {result?.ok
              ? `Import ${result.registers.length} register${result.registers.length === 1 ? "" : "s"}`
              : "Import"}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-[13.5px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="register-json" className="font-medium">
            JSON
          </label>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setText(EXAMPLE)}>
              Show example
            </Button>
            <Button size="sm" variant="secondary" icon={<Upload className="size-4" />} onClick={() => fileInput.current?.click()}>
              Load .json file
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json,text/plain"
              className="hidden"
              onChange={(e) => {
                void loadFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
        </div>
        <Textarea
          id="register-json"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={12}
          spellCheck={false}
          autoFocus
          maxLength={MAX_IMPORT_CHARS}
          placeholder={'[ { "parameter_code": "ua", "address": 37, "data_type": "int16", "scale": 0.1, "ratio": "pt" }, … ]\n\nor a whole meter model: { "manufacturer": …, "model": …, "registers": [ … ] }'}
          className="font-mono text-[12.5px] leading-relaxed"
          aria-invalid={result && !result.ok ? true : undefined}
          aria-describedby="register-json-help"
        />

        <p id="register-json-help" className="text-[12.5px] text-muted">
          Each register needs <code className="font-mono">parameter_code</code>, <code className="font-mono">address</code> and{" "}
          <code className="font-mono">data_type</code>. Left out: <code className="font-mono">function_code</code> 3,{" "}
          <code className="font-mono">word_order</code> and <code className="font-mono">byte_order</code> big,{" "}
          <code className="font-mono">scale</code> 1, <code className="font-mono">ratio</code> none.
        </p>

        <FormError message={fileError} />
        {result && !result.ok && (
          <div role="alert" className="rounded-lg border border-danger/25 bg-danger-bg px-3 py-2 text-[13px] text-danger">
            <ul className="list-disc space-y-0.5 pl-4">
              {result.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}
        {result?.ok && (
          <div className="flex items-start gap-2 rounded-lg border border-ok/25 bg-ok-bg px-3 py-2 text-[13px] text-ok" role="status">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>
              {result.registers.length} register{result.registers.length === 1 ? "" : "s"} read.
              {detailNames.length > 0 && ` It also fills in: ${detailNames.map((n) => n.replaceAll("_", " ")).join(", ")}.`}{" "}
              Overlaps, duplicates and unknown parameters show in the table afterwards.
            </span>
          </div>
        )}

        {rows.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="mb-2 font-medium">The map already has {rows.length} register{rows.length === 1 ? "" : "s"}</legend>
            {(
              [
                ["replace", "Replace them", "The imported registers become the whole map."],
                ["append", "Add to them", "The imported registers are added after the current ones."],
              ] as const
            ).map(([value, label, hint]) => (
              <label
                key={value}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2",
                  mode === value ? "border-brand bg-mint/40" : "border-line hover:bg-sunken/60",
                )}
              >
                <input type="radio" name="import-mode" value={value} checked={mode === value} onChange={() => setMode(value)} className="mt-1 accent-brand" />
                <span>
                  <span className="font-medium">{label}</span>
                  <span className="block text-[12.5px] text-muted">{hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
      </div>
    </Dialog>
  );
}
