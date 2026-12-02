"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormError, FormGrid, Input, Select } from "@/components/ui/form";
import { flattenZones } from "@/lib/api/lookups";
import {
  MAX_PAGE,
  useCreateMeter,
  useDevices,
  useMeterModels,
  useMeters,
  useUpdateMeter,
  useZones,
} from "@/lib/api/queries";
import { METER_ROLES, type Meter, type MeterInput } from "@/lib/api/types";
import { applyServerError } from "@/lib/forms";
import { blankToNull } from "@/lib/utils";

const ratio = z
  .string()
  .trim()
  .min(1, "Required.")
  .refine((v) => Number(v) > 0 && Number(v) <= 100_000, "Between 0 and 100 000 (greater than 0).");

const schema = z
  .object({
    name: z.string().trim().max(200),
    serial_number: z.string().trim().max(100),
    meter_model_id: z.string().min(1, "Choose the meter model."),
    phase_type: z.enum(["single", "three"]),
    role: z.enum(["main_incomer", "sub_meter", "solar", "generator", "other"]),
    zone_id: z.string(),
    device_id: z.string(),
    modbus_slave_id: z.string().trim(),
    ct_ratio: ratio,
    pt_ratio: ratio,
    parent_meter_id: z.string(),
    installed_at: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.modbus_slave_id !== "") {
      const n = Number(v.modbus_slave_id);
      if (!Number.isInteger(n) || n < 1 || n > 247) {
        ctx.addIssue({ code: "custom", path: ["modbus_slave_id"], message: "A whole number from 1 to 247." });
      }
    } else if (v.device_id) {
      ctx.addIssue({ code: "custom", path: ["modbus_slave_id"], message: "A meter on a device needs its slave ID." });
    }
  });
type Values = z.infer<typeof schema>;

const FIELDS = [
  "name",
  "serial_number",
  "meter_model_id",
  "phase_type",
  "role",
  "zone_id",
  "device_id",
  "modbus_slave_id",
  "ct_ratio",
  "pt_ratio",
  "parent_meter_id",
  "installed_at",
] as const;

function toInput(v: Values): MeterInput {
  return {
    name: blankToNull(v.name),
    serial_number: blankToNull(v.serial_number),
    meter_model_id: v.meter_model_id,
    phase_type: v.phase_type,
    role: v.role,
    zone_id: v.zone_id || null,
    device_id: v.device_id || null,
    modbus_slave_id: v.modbus_slave_id === "" ? null : Number(v.modbus_slave_id),
    ct_ratio: Number(v.ct_ratio),
    pt_ratio: Number(v.pt_ratio),
    parent_meter_id: v.parent_meter_id || null,
    // A date picked in the browser, stored as the start of that day in UTC.
    installed_at: v.installed_at ? `${v.installed_at}T00:00:00Z` : null,
  };
}

function defaults(meter?: Meter, preset?: Partial<Values>): Values {
  return {
    name: meter?.name ?? "",
    serial_number: meter?.serial_number ?? "",
    meter_model_id: meter?.meter_model_id ?? "",
    phase_type: meter?.phase_type ?? "three",
    role: meter?.role ?? "sub_meter",
    zone_id: meter?.zone_id ?? "",
    device_id: meter?.device_id ?? "",
    modbus_slave_id: meter?.modbus_slave_id?.toString() ?? "",
    ct_ratio: meter?.ct_ratio?.toString() ?? "1",
    pt_ratio: meter?.pt_ratio?.toString() ?? "1",
    parent_meter_id: meter?.parent_meter_id ?? "",
    installed_at: meter?.installed_at?.slice(0, 10) ?? "",
    ...preset,
  };
}

export function MeterDialog({
  open,
  onOpenChange,
  siteId,
  meter,
  preset,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  siteId: string;
  meter?: Meter;
  preset?: Partial<Values>;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={meter ? "Edit meter" : "Add a meter"}
      description="A meter can be added before it is wired up; link it to its gateway and slave ID when the device is approved."
    >
      <MeterForm siteId={siteId} meter={meter} preset={preset} onDone={() => onOpenChange(false)} />
    </Dialog>
  );
}

function MeterForm({ siteId, meter, preset, onDone }: { siteId: string; meter?: Meter; preset?: Partial<Values>; onDone: () => void }) {
  const create = useCreateMeter(siteId);
  const update = useUpdateMeter(siteId);
  const [formError, setFormError] = useState<string | null>(null);

  const models = useMeterModels({ limit: MAX_PAGE });
  const zones = useZones(siteId);
  const devices = useDevices({ site_id: siteId, limit: MAX_PAGE });
  const meters = useMeters(siteId, { limit: MAX_PAGE });
  const flatZones = useMemo(() => flattenZones(zones.data ?? []), [zones.data]);

  const initial = defaults(meter, preset);
  const { register, handleSubmit, setError, control, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: initial,
  });
  const [deviceId, phaseType] = useWatch({ control, name: ["device_id", "phase_type"] });
  const pending = create.isPending || update.isPending;

  // Slave IDs already taken on the chosen device (by other active meters).
  const usedSlaveIds = useMemo(() => {
    if (!deviceId) return [];
    return (meters.data?.items ?? [])
      .filter((m) => m.device_id === deviceId && m.is_active && m.id !== meter?.id && m.modbus_slave_id !== null)
      .map((m) => m.modbus_slave_id as number)
      .sort((a, b) => a - b);
  }, [deviceId, meters.data, meter?.id]);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const input = toInput(values);
    try {
      if (meter) {
        const before = toInput(defaults(meter));
        const changes = Object.fromEntries(
          Object.entries(input).filter(([k, v]) => before[k as keyof MeterInput] !== v),
        ) as Partial<MeterInput>;
        if (Object.keys(changes).length === 0) {
          onDone();
          return;
        }
        await update.mutateAsync({ id: meter.id, ...changes });
        toast.success("Meter updated");
      } else {
        await create.mutateAsync(input);
        toast.success("Meter added");
      }
      onDone();
    } catch (error) {
      setFormError(
        applyServerError(error, setError, FIELDS, {
          slave_id_in_use: "modbus_slave_id",
          slave_id_required: "modbus_slave_id",
          unknown_meter_model: "meter_model_id",
          model_missing_required_parameters: "meter_model_id",
          invalid_zone: "zone_id",
          invalid_device: "device_id",
          invalid_parent_meter: "parent_meter_id",
          meter_cycle: "parent_meter_id",
        }),
      );
    }
  });

  const e = formState.errors;
  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      <FormError message={formError} />

      <fieldset className="space-y-4">
        <legend className="mb-3 text-[13px] font-semibold">What it is</legend>
        <FormGrid>
          <Field label="Name" hint="A label people recognise, e.g. “Loom Line 1”." error={e.name?.message}>
            {(p) => <Input {...p} {...register("name")} maxLength={200} autoFocus placeholder="Loom Line 1" />}
          </Field>
          <Field label="Serial number" error={e.serial_number?.message}>
            {(p) => <Input {...p} {...register("serial_number")} maxLength={100} className="font-mono" />}
          </Field>
          <Field label="Meter model" required error={e.meter_model_id?.message}>
            {(p) => (
              <Select {...p} {...register("meter_model_id")}>
                <option value="">{models.isPending ? "Loading…" : "Choose a model"}</option>
                {models.data?.items.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.manufacturer} {m.model}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field
            label="Phase type"
            required
            hint={phaseType === "three" ? "The model must map all three voltages and currents." : "The model must map ua and ia."}
            error={e.phase_type?.message}
          >
            {(p) => (
              <Select {...p} {...register("phase_type")}>
                <option value="three">Three-phase</option>
                <option value="single">Single-phase</option>
              </Select>
            )}
          </Field>
          <Field label="Role" hint="Analytics uses it, e.g. solar isn't counted as consumption." error={e.role?.message}>
            {(p) => (
              <Select {...p} {...register("role")}>
                {Object.entries(METER_ROLES).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Installed on" error={e.installed_at?.message}>
            {(p) => <Input {...p} {...register("installed_at")} type="date" />}
          </Field>
        </FormGrid>
      </fieldset>

      <fieldset className="space-y-4 border-t border-line pt-5">
        <legend className="sr-only">Where it is</legend>
        <h3 className="text-[13px] font-semibold">Where it is</h3>
        <FormGrid>
          <Field label="Zone" error={e.zone_id?.message}>
            {(p) => (
              <Select {...p} {...register("zone_id")}>
                <option value="">No zone</option>
                {flatZones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {" ".repeat(z.depth)}
                    {z.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Parent meter" hint="The meter upstream of this one, e.g. the main incomer." error={e.parent_meter_id?.message}>
            {(p) => (
              <Select {...p} {...register("parent_meter_id")}>
                <option value="">None</option>
                {meters.data?.items
                  .filter((m) => m.id !== meter?.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name ?? m.serial_number ?? "Unnamed meter"}
                      {!m.is_active ? " (deactivated)" : ""}
                    </option>
                  ))}
              </Select>
            )}
          </Field>
        </FormGrid>
      </fieldset>

      <fieldset className="space-y-4 border-t border-line pt-5">
        <legend className="sr-only">Wiring</legend>
        <h3 className="text-[13px] font-semibold">Wiring</h3>
        <FormGrid className="lg:grid-cols-4">
          <Field label="Gateway" error={e.device_id?.message} className="lg:col-span-2">
            {(p) => (
              <Select {...p} {...register("device_id")}>
                <option value="">Not wired yet</option>
                {devices.data?.items.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name ? `${d.name} · ${d.hardware_id}` : d.hardware_id}
                    {d.status !== "active" ? ` (${d.status})` : ""}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field
            label="Slave ID"
            required={Boolean(deviceId)}
            hint={usedSlaveIds.length ? `In use: ${usedSlaveIds.join(", ")}` : "1–247, as set on the meter's panel"}
            error={e.modbus_slave_id?.message}
            className="lg:col-span-2"
          >
            {(p) => (
              <Input {...p} {...register("modbus_slave_id")} type="number" min={1} max={247} step={1} inputMode="numeric" />
            )}
          </Field>
          <Field label="CT ratio" required hint="Current transformer; 1 if none." error={e.ct_ratio?.message} className="lg:col-span-2">
            {(p) => <Input {...p} {...register("ct_ratio")} type="number" step="any" min="0" inputMode="decimal" />}
          </Field>
          <Field label="PT ratio" required hint="Voltage transformer; 1 if none." error={e.pt_ratio?.message} className="lg:col-span-2">
            {(p) => <Input {...p} {...register("pt_ratio")} type="number" step="any" min="0" inputMode="decimal" />}
          </Field>
        </FormGrid>
      </fieldset>

      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button variant="secondary" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" loading={pending}>
          {meter ? "Save changes" : "Add meter"}
        </Button>
      </div>
    </form>
  );
}
