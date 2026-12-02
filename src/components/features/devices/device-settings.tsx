"use client";

import type { FieldErrors, FieldValues, Path, UseFormRegister } from "react-hook-form";
import { z } from "zod";
import { Field, FormGrid, Input, Select } from "@/components/ui/form";
import { BAUD_RATES, PARITIES, type Device, type DeviceSettings } from "@/lib/api/types";
import { formatInterval } from "@/lib/format";

/**
 * Intervals and RS-485 bus settings, shared by the approve and edit forms. Intervals are
 * entered in seconds and sent in milliseconds; limits match enervtek-core (100 ms to a day,
 * upload never shorter than read).
 */
export const settingsSchema = z
  .object({
    read_interval_s: z.coerce.number<string>().min(0.1, "At least 0.1 s.").max(86_400, "At most a day."),
    upload_interval_s: z.coerce.number<string>().min(0.1, "At least 0.1 s.").max(86_400, "At most a day."),
    baud_rate: z.coerce.number<string>(),
    parity: z.enum(["N", "E", "O"]),
    data_bits: z.coerce.number<string>().pipe(z.union([z.literal(7), z.literal(8)])),
    stop_bits: z.coerce.number<string>().pipe(z.union([z.literal(1), z.literal(2)])),
    modbus_timeout_ms: z.coerce.number<string>().int("Whole milliseconds.").min(10, "At least 10 ms.").max(60_000, "At most 60 000 ms."),
  })
  .refine((v) => v.upload_interval_s >= v.read_interval_s, {
    message: "The upload interval can't be shorter than the read interval.",
    path: ["upload_interval_s"],
  });

export type SettingsInput = z.input<typeof settingsSchema>;
export type SettingsValues = z.output<typeof settingsSchema>;

export function settingsDefaults(d: Device): SettingsInput {
  return {
    read_interval_s: String(d.read_interval_ms / 1000),
    upload_interval_s: String(d.upload_interval_ms / 1000),
    baud_rate: String(d.baud_rate),
    parity: d.parity,
    data_bits: String(d.data_bits),
    stop_bits: String(d.stop_bits),
    modbus_timeout_ms: String(d.modbus_timeout_ms),
  };
}

export function toSettings(v: SettingsValues): Required<DeviceSettings> {
  return {
    read_interval_ms: Math.round(v.read_interval_s * 1000),
    upload_interval_ms: Math.round(v.upload_interval_s * 1000),
    baud_rate: v.baud_rate,
    parity: v.parity,
    data_bits: v.data_bits,
    stop_bits: v.stop_bits,
    modbus_timeout_ms: v.modbus_timeout_ms,
  };
}

/** Only the settings that differ from the device's current ones. */
export function changedSettings(device: Device, next: Required<DeviceSettings>): DeviceSettings {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(next)) {
    if (device[k as keyof Device] !== v) out[k] = v;
  }
  return out as DeviceSettings;
}


export function DeviceSettingsFields<T extends FieldValues & SettingsInput>({
  register,
  errors,
  watchRead,
  watchUpload,
}: {
  register: UseFormRegister<T>;
  errors: FieldErrors<SettingsInput>;
  watchRead?: string;
  watchUpload?: string;
}) {
  const field = (name: keyof SettingsInput) => register(name as Path<T>);
  const readMs = Number(watchRead) * 1000;
  const uploadMs = Number(watchUpload) * 1000;
  const perUpload = readMs > 0 && uploadMs >= readMs ? Math.floor(uploadMs / readMs) : null;

  return (
    <div className="space-y-5">
      <div>
        <h3 className="mb-3 text-[13px] font-semibold">Timing</h3>
        <FormGrid>
          <Field
            label="Read meters every"
            hint={readMs > 0 ? `${formatInterval(readMs)} per Modbus read cycle` : "Seconds"}
            error={errors.read_interval_s?.message}
          >
            {(p) => <Input {...p} {...field("read_interval_s")} type="number" step="0.1" min="0.1" inputMode="decimal" />}
          </Field>
          <Field
            label="Upload every"
            hint={perUpload ? `About ${perUpload} reading${perUpload === 1 ? "" : "s"} per meter in each message` : "Seconds"}
            error={errors.upload_interval_s?.message}
          >
            {(p) => <Input {...p} {...field("upload_interval_s")} type="number" step="0.1" min="0.1" inputMode="decimal" />}
          </Field>
        </FormGrid>
      </div>
      <div>
        <h3 className="mb-3 text-[13px] font-semibold">RS-485 bus</h3>
        <p className="-mt-2 mb-3 text-[12.5px] text-muted">Must match what is set on every meter&apos;s front panel.</p>
        <FormGrid className="lg:grid-cols-3">
          <Field label="Baud rate" error={errors.baud_rate?.message}>
            {(p) => (
              <Select {...p} {...field("baud_rate")}>
                {BAUD_RATES.map((b) => (
                  <option key={b} value={b}>{b.toLocaleString()}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Parity" error={errors.parity?.message}>
            {(p) => (
              <Select {...p} {...field("parity")}>
                {Object.entries(PARITIES).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Data bits" error={errors.data_bits?.message}>
            {(p) => (
              <Select {...p} {...field("data_bits")}>
                <option value="8">8</option>
                <option value="7">7</option>
              </Select>
            )}
          </Field>
          <Field label="Stop bits" error={errors.stop_bits?.message}>
            {(p) => (
              <Select {...p} {...field("stop_bits")}>
                <option value="1">1</option>
                <option value="2">2</option>
              </Select>
            )}
          </Field>
          <Field label="Modbus timeout (ms)" error={errors.modbus_timeout_ms?.message}>
            {(p) => <Input {...p} {...field("modbus_timeout_ms")} type="number" min="10" max="60000" step="1" inputMode="numeric" />}
          </Field>
        </FormGrid>
      </div>
    </div>
  );
}
