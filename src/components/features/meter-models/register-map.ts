import { REGISTER_WIDTH, type DataType, type Parameter, type Ratio, type Register } from "@/lib/api/types";

/**
 * Register map rules, mirroring enervtek-core's services/register_maps.py so problems show
 * while typing. The server checks again and has the final word.
 */

export const LAST_ADDRESS = 65535;
/** Most values one meter model may map: the API's MAX_REGISTERS_PER_MODEL and the ESP firmware's
 *  kMaxRegistersPerMeter (1.0.2+). The whole catalog (321) fits. */
export const MAX_REGISTERS_PER_MODEL = 350;
export const ALWAYS_REQUIRED = ["ua", "ia"];
export const THREE_PHASE_REQUIRED = ["ua", "ub", "uc", "ia", "ib", "ic"];

export interface RegisterRow extends Omit<Register, "address" | "scale"> {
  /** Stable key for React; not sent. */
  key: string;
  address: string;
  scale: string;
}

export interface Problem {
  message: string;
  index?: number;
}

let counter = 0;
export const newKey = () => `r${++counter}-${Date.now().toString(36)}`;

/** Units scaled by both transformer ratios: power and energy. */
const POWER_UNITS = new Set(["kW", "kvar", "kVA", "kWh", "kvarh", "kVAh"]);

/**
 * The usual transformer ratio for a parameter, from its unit: volts PT, amps CT, power and
 * energy both. Everything else (%, degrees, Hz, °C, power factor, crest/K factor) none.
 */
export function defaultRatio(p: Parameter | undefined): Ratio {
  if (!p) return "none";
  if (p.unit === "V") return "pt";
  if (p.unit === "A") return "ct";
  if (p.unit && POWER_UNITS.has(p.unit)) return "ct_pt";
  return "none";
}

export function emptyRow(parameter?: Parameter, address = 0): RegisterRow {
  return {
    key: newKey(),
    parameter_code: parameter?.code ?? "",
    function_code: 3,
    address: String(address),
    data_type: "float32",
    word_order: "big",
    byte_order: "big",
    scale: "1",
    ratio: defaultRatio(parameter),
  };
}

export function toRows(registers: Register[]): RegisterRow[] {
  return registers.map((r) => ({ ...r, key: newKey(), address: String(r.address), scale: String(r.scale) }));
}

export function toRegisters(rows: RegisterRow[]): Register[] {
  return rows.map((r) => ({
    parameter_code: r.parameter_code,
    function_code: r.function_code,
    address: Number(r.address),
    data_type: r.data_type,
    word_order: r.word_order,
    byte_order: r.byte_order,
    scale: Number(r.scale),
    ratio: r.ratio,
  }));
}

/** The next free address after the last register of the same function code. */
export function nextAddress(rows: RegisterRow[], functionCode = 3) {
  let next = 0;
  for (const r of rows) {
    if (r.function_code !== functionCode) continue;
    const a = Number(r.address);
    if (Number.isInteger(a)) next = Math.max(next, a + REGISTER_WIDTH[r.data_type]);
  }
  return Math.min(next, LAST_ADDRESS);
}

export function validate(rows: RegisterRow[], maxRead: number, known: Set<string>): Problem[] {
  const problems: Problem[] = [];
  const seen = new Map<string, number>();

  rows.forEach((r, i) => {
    if (!r.parameter_code) problems.push({ index: i, message: "Choose a parameter." });
    else if (known.size && !known.has(r.parameter_code)) problems.push({ index: i, message: `Unknown parameter '${r.parameter_code}'.` });
    else if (seen.has(r.parameter_code)) problems.push({ index: i, message: `'${r.parameter_code}' is already mapped by register ${seen.get(r.parameter_code)! + 1}.` });
    else seen.set(r.parameter_code, i);

    const address = Number(r.address);
    const width = REGISTER_WIDTH[r.data_type as DataType];
    if (r.address.trim() === "" || !Number.isInteger(address) || address < 0 || address > LAST_ADDRESS) {
      problems.push({ index: i, message: "The address must be a whole number from 0 to 65535." });
    } else if (address + width - 1 > LAST_ADDRESS) {
      problems.push({ index: i, message: `A ${r.data_type} at address ${address} runs past address ${LAST_ADDRESS}.` });
    }
    if (width > maxRead) problems.push({ index: i, message: `A ${r.data_type} needs ${width} registers, more than the ${maxRead} read at once.` });

    const scale = Number(r.scale);
    if (r.scale.trim() === "" || !Number.isFinite(scale)) problems.push({ index: i, message: "The scale must be a number." });
    else if (scale === 0) problems.push({ index: i, message: "The scale can't be 0." });
  });

  // Overlaps, per function code in address order (same walk as the server).
  const order = rows
    .map((r, i) => ({ r, i, a: Number(r.address) }))
    .filter((x) => Number.isInteger(x.a))
    .sort((x, y) => x.r.function_code - y.r.function_code || x.a - y.a);
  let furthest: { r: RegisterRow; i: number; a: number } | null = null;
  for (const cur of order) {
    if (furthest && furthest.r.function_code !== cur.r.function_code) furthest = null;
    const end = (x: { r: RegisterRow; a: number }) => x.a + REGISTER_WIDTH[x.r.data_type] - 1;
    if (furthest && cur.a <= end(furthest)) {
      problems.push({
        index: cur.i,
        message: `Overlaps '${furthest.r.parameter_code || "?"}' (addresses ${furthest.a}–${end(furthest)}) in function code ${cur.r.function_code}.`,
      });
    }
    if (!furthest || end(cur) > end(furthest)) furthest = cur;
  }

  const mapped = new Set(rows.map((r) => r.parameter_code));
  const missing = ALWAYS_REQUIRED.filter((c) => !mapped.has(c));
  if (missing.length) problems.push({ message: `Every meter model must map ${missing.join(", ")}.` });
  if (rows.length > MAX_REGISTERS_PER_MODEL) {
    problems.push({ message: `At most ${MAX_REGISTERS_PER_MODEL} registers per model; this has ${rows.length}.` });
  }
  return problems;
}

/** Which meter types a map supports, for the summary badge. */
export function phaseSupport(rows: RegisterRow[]): "three" | "single" | "none" {
  const mapped = new Set(rows.map((r) => r.parameter_code));
  if (THREE_PHASE_REQUIRED.every((c) => mapped.has(c))) return "three";
  if (ALWAYS_REQUIRED.every((c) => mapped.has(c))) return "single";
  return "none";
}
