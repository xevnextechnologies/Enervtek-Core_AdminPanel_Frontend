import { z } from "zod";
import { DATA_TYPES, RATIOS, type Register } from "@/lib/api/types";
import { MAX_REGISTERS_PER_MODEL as MAX_REGISTERS, newKey, type RegisterRow } from "./register-map";

/**
 * Register maps as JSON, in the same shape as enervtek-core's API
 * (POST /meter-models and PUT /meter-models/{id}/registers), so a map can be pasted from
 * the API docs, another model, or a script.
 *
 * Accepted: an array of registers, `{ "registers": [...] }`, or a whole meter model
 * (`manufacturer`, `model`, `description`, `max_read_registers`, `registers`). Fields left
 * out get the API's defaults. Overlaps, duplicates and unknown parameters are reported by
 * the register map editor after the import, like for rows typed by hand.
 */

export const MAX_IMPORT_CHARS = 512_000;

const ORDER = z.enum(["big", "little"], { error: "must be \"big\" or \"little\"" });

const registerSchema = z.strictObject(
  {
    parameter_code: z
      .string({ error: "is required (a parameter code such as \"ua\")" })
      .trim()
      .toLowerCase()
      .min(1, "can't be empty")
      .max(50),
    function_code: z.union([z.literal(3), z.literal(4)], { error: "must be 3 or 4" }).default(3),
    address: z
      .number({ error: "is required (a whole number from 0 to 65535)" })
      .int("must be a whole number")
      .min(0, "can't be negative")
      .max(65535, "can be at most 65535"),
    data_type: z.enum(DATA_TYPES, { error: `must be one of ${DATA_TYPES.join(", ")}` }),
    word_order: ORDER.default("big"),
    byte_order: ORDER.default("big"),
    scale: z.number({ error: "must be a number" }).refine((v) => Number.isFinite(v) && v !== 0, "can't be 0").default(1),
    ratio: z
      .enum(Object.keys(RATIOS) as [keyof typeof RATIOS, ...(keyof typeof RATIOS)[]], {
        error: `must be one of ${Object.keys(RATIOS).join(", ")}`,
      })
      .default("none"),
  },
  { error: (issue) => (issue.code === "unrecognized_keys" ? undefined : "must be an object") },
);

const detailsSchema = z.object({
  manufacturer: z.string().trim().min(1).max(100).optional(),
  model: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  max_read_registers: z.number().int().min(1).max(125).optional(),
});

export interface ImportedDetails {
  manufacturer?: string;
  model?: string;
  description?: string | null;
  max_read_registers?: number;
}

export type ImportResult =
  | { ok: true; registers: Register[]; details: ImportedDetails }
  | { ok: false; errors: string[] };

function describe(path: PropertyKey[], registers: unknown[]): string {
  const [index, field] = path;
  if (typeof index !== "number") return "";
  const code = (registers[index] as { parameter_code?: unknown } | undefined)?.parameter_code;
  const label = `Register ${index + 1}${typeof code === "string" && code ? ` (${code})` : ""}`;
  return field === undefined ? label : `${label}: "${String(field)}"`;
}

/** Parse pasted JSON into registers (and model details, when the JSON has them). */
export function parseRegisterJson(text: string): ImportResult {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, errors: ["Paste the JSON first."] };
  if (trimmed.length > MAX_IMPORT_CHARS) return { ok: false, errors: ["That's too much text for one meter model."] };

  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch (e) {
    const reason = e instanceof Error ? e.message : "";
    return { ok: false, errors: [`This isn't valid JSON. ${reason}`.trim()] };
  }

  let list: unknown;
  let details: ImportedDetails = {};
  if (Array.isArray(data)) {
    list = data;
  } else if (data && typeof data === "object" && "registers" in data) {
    list = (data as { registers: unknown }).registers;
    const parsedDetails = detailsSchema.safeParse(data);
    if (!parsedDetails.success) {
      return {
        ok: false,
        errors: parsedDetails.error.issues.map((i) => `"${String(i.path[0])}": ${i.message}`),
      };
    }
    details = parsedDetails.data;
  } else {
    return { ok: false, errors: ["Expected a list of registers, or an object with a \"registers\" list."] };
  }

  if (!Array.isArray(list)) return { ok: false, errors: ["\"registers\" must be a list."] };
  if (list.length === 0) return { ok: false, errors: ["The list has no registers."] };
  if (list.length > MAX_REGISTERS) return { ok: false, errors: [`At most ${MAX_REGISTERS} registers per model; this has ${list.length}.`] };

  const parsed = z.array(registerSchema).safeParse(list);
  if (!parsed.success) {
    const errors = parsed.error.issues.slice(0, 12).map((issue) => {
      const where = describe(issue.path, list as unknown[]);
      if (issue.code === "unrecognized_keys") {
        return `${where}: unknown field${issue.keys.length > 1 ? "s" : ""} ${issue.keys.map((k) => `"${k}"`).join(", ")}.`;
      }
      return `${where} ${issue.message}.`;
    });
    if (parsed.error.issues.length > 12) errors.push(`…and ${parsed.error.issues.length - 12} more.`);
    return { ok: false, errors };
  }
  return { ok: true, registers: parsed.data, details };
}

export function registersToRows(registers: Register[]): RegisterRow[] {
  return registers.map((r) => ({ ...r, key: newKey(), address: String(r.address), scale: String(r.scale) }));
}

/** The map as JSON for copying, without the API's defaults so it stays short. */
export function rowsToJson(rows: RegisterRow[]): string {
  const registers = rows.map((r) => {
    const out: Record<string, unknown> = { parameter_code: r.parameter_code };
    if (r.function_code !== 3) out.function_code = r.function_code;
    out.address = Number(r.address);
    out.data_type = r.data_type;
    if (r.word_order !== "big") out.word_order = r.word_order;
    if (r.byte_order !== "big") out.byte_order = r.byte_order;
    if (Number(r.scale) !== 1) out.scale = Number(r.scale);
    if (r.ratio !== "none") out.ratio = r.ratio;
    return out;
  });
  return `[\n${registers.map((r) => `  ${JSON.stringify(r)}`).join(",\n")}\n]`;
}
