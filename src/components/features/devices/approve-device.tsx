"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, FormError, FormGrid, Input, Select } from "@/components/ui/form";
import { MAX_PAGE, useApproveDevice, useOrganizations, useSites } from "@/lib/api/queries";
import type { Device } from "@/lib/api/types";
import { applyServerError } from "@/lib/forms";
import { blankToNull, cn } from "@/lib/utils";
import { DeviceSettingsFields, settingsDefaults, settingsSchema, toSettings } from "./device-settings";

const schema = z
  .object({
    organization_id: z.string().min(1, "Choose the company."),
    site_id: z.string().min(1, "Choose the factory."),
    name: z.string().trim().max(200),
  })
  .and(settingsSchema);
type Input = z.input<typeof schema>;
type Output = z.output<typeof schema>;

/**
 * Claim a pending device for a factory. On its next registration attempt the device hears
 * "active", gets its MQTT broker login, downloads its config and starts sending.
 */
export function ApproveDevice({ device }: { device: Device }) {
  const approve = useApproveDevice(device.id);
  const [formError, setFormError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const { register, handleSubmit, setError, setValue, control, formState } = useForm<Input, unknown, Output>({
    resolver: zodResolver(schema),
    defaultValues: {
      // After a key reset the previous company and factory are kept as a suggestion.
      organization_id: device.organization_id ?? "",
      site_id: device.site_id ?? "",
      name: device.name ?? "",
      ...settingsDefaults(device),
    },
  });
  const [orgId, readS, uploadS] = useWatch({ control, name: ["organization_id", "read_interval_s", "upload_interval_s"] });

  const orgs = useOrganizations({ is_active: true, limit: MAX_PAGE });
  const sites = useSites(orgId || null, { is_active: true, limit: MAX_PAGE });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      await approve.mutateAsync({
        organization_id: v.organization_id,
        site_id: v.site_id,
        name: blankToNull(v.name),
        ...toSettings(v),
      });
      toast.success("Device approved. It will connect on its next registration attempt.");
    } catch (error) {
      setFormError(
        applyServerError(error, setError, ["organization_id", "site_id", "name"], {
          unknown_site: "site_id",
          site_not_in_organization: "site_id",
          site_inactive: "site_id",
          invalid_intervals: "upload_interval_s",
        }),
      );
    }
  });

  return (
    <section className="card overflow-hidden border-warn/30">
      <header className="flex items-start gap-3 border-b border-warn/20 bg-warn-bg/60 px-5 py-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-warn-bg text-warn">
          <ShieldCheck className="size-5" />
        </span>
        <div>
          <h2 className="text-[15px] font-semibold">Approve this device</h2>
          <p className="text-[13px] text-muted">
            Check the hardware ID against the label on the gateway before approving. Unknown devices can be disabled instead.
          </p>
        </div>
      </header>
      <form onSubmit={onSubmit} className="space-y-4 p-5" noValidate>
        <FormError message={formError} />
        <FormGrid>
          <Field label="Company" required error={formState.errors.organization_id?.message}>
            {(p) => (
              <Select
                {...p}
                {...register("organization_id", { onChange: () => setValue("site_id", "") })}
                disabled={orgs.isPending}
              >
                <option value="">{orgs.isPending ? "Loading…" : "Choose a company"}</option>
                {orgs.data?.items.map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field
            label="Factory"
            required
            error={formState.errors.site_id?.message}
            hint={orgId && sites.data?.items.length === 0 ? "This company has no active factories yet." : undefined}
          >
            {(p) => (
              <Select {...p} {...register("site_id")} disabled={!orgId || sites.isPending}>
                <option value="">{!orgId ? "Choose the company first" : "Choose a factory"}</option>
                {sites.data?.items.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </Select>
            )}
          </Field>
        </FormGrid>
        <Field label="Name" hint="Optional, e.g. where it's mounted: “Weaving Hall panel”." error={formState.errors.name?.message}>
          {(p) => <Input {...p} {...register("name")} maxLength={200} placeholder="Weaving Hall panel" />}
        </Field>

        <button
          type="button"
          onClick={() => setShowAdvanced((s) => !s)}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-brand"
          aria-expanded={showAdvanced}
        >
          <ChevronDown className={cn("size-4 transition-transform", showAdvanced && "rotate-180")} />
          Intervals and bus settings
        </button>
        <div hidden={!showAdvanced}>
          <DeviceSettingsFields register={register} errors={formState.errors} watchRead={readS} watchUpload={uploadS} />
        </div>

        <div className="flex justify-end pt-1">
          <Button type="submit" loading={approve.isPending} icon={<ShieldCheck className="size-4" />}>
            Approve device
          </Button>
        </div>
      </form>
    </section>
  );
}
