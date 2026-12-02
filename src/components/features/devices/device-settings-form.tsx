"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Info } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/data";
import { Field, FormError, Input } from "@/components/ui/form";
import { useUpdateDevice } from "@/lib/api/queries";
import type { Device } from "@/lib/api/types";
import { applyServerError } from "@/lib/forms";
import { blankToNull } from "@/lib/utils";
import { changedSettings, DeviceSettingsFields, settingsDefaults, settingsSchema, toSettings } from "./device-settings";

const schema = z.object({ name: z.string().trim().max(200) }).and(settingsSchema);
type Input = z.input<typeof schema>;
type Output = z.output<typeof schema>;

/**
 * Edit a device's name, intervals and bus settings. Only changed fields are sent. A change
 * alters the device's config_hash, so the ESP32 fetches its new config after its next
 * upload: no visit to the factory needed.
 */
export function DeviceSettingsForm({ device }: { device: Device }) {
  const update = useUpdateDevice(device.id);
  const [formError, setFormError] = useState<string | null>(null);
  const defaults = { name: device.name ?? "", ...settingsDefaults(device) };

  const { register, handleSubmit, setError, control, formState, reset } = useForm<Input, unknown, Output>({
    resolver: zodResolver(schema),
    values: defaults,
  });
  const [readS, uploadS] = useWatch({ control, name: ["read_interval_s", "upload_interval_s"] });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    const body = {
      ...changedSettings(device, toSettings(v)),
      ...(blankToNull(v.name) !== device.name ? { name: blankToNull(v.name) } : {}),
    };
    if (Object.keys(body).length === 0) {
      toast.info("Nothing changed.");
      return;
    }
    try {
      await update.mutateAsync(body);
      toast.success("Settings saved. The device picks them up after its next upload.");
    } catch (error) {
      setFormError(applyServerError(error, setError, ["name"], { invalid_intervals: "upload_interval_s" }));
    }
  });

  return (
    <Panel title="Settings" description="Name, timing and the RS-485 bus shared by this gateway's meters.">
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <FormError message={formError} />
        <Field label="Name" error={formState.errors.name?.message}>
          {(p) => <Input {...p} {...register("name")} maxLength={200} placeholder="Weaving Hall panel" />}
        </Field>
        <DeviceSettingsFields register={register} errors={formState.errors} watchRead={readS} watchUpload={uploadS} />
        <div className="flex items-start gap-2 rounded-lg bg-info-bg px-3 py-2.5 text-[12.5px] text-info">
          <Info className="mt-0.5 size-4 shrink-0" />
          The gateway notices the change in the reply to its next upload and downloads its new configuration. It
          runs one more cycle with the old settings first.
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={!formState.isDirty || update.isPending} onClick={() => reset(defaults)}>
            Discard
          </Button>
          <Button type="submit" loading={update.isPending} disabled={!formState.isDirty}>
            Save settings
          </Button>
        </div>
      </form>
    </Panel>
  );
}
