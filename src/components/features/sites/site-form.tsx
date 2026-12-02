"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormError, FormGrid, Input, Select, Textarea } from "@/components/ui/form";
import { useCreateSite, useUpdateSite } from "@/lib/api/queries";
import type { Site } from "@/lib/api/types";
import { applyServerError } from "@/lib/forms";
import { blankToNull } from "@/lib/utils";

const DEFAULT_TIMEZONE = "Asia/Karachi";

const coordinate = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || (!Number.isNaN(Number(v)) && Number(v) >= min && Number(v) <= max), `${label} must be between ${min} and ${max}.`);

const schema = z
  .object({
    name: z.string().trim().min(1, "Enter the factory name.").max(200),
    address: z.string().trim().max(500),
    latitude: coordinate(-90, 90, "Latitude"),
    longitude: coordinate(-180, 180, "Longitude"),
    timezone: z.string().min(1, "Choose a timezone."),
  })
  .refine((v) => (v.latitude === "") === (v.longitude === ""), {
    message: "Enter both latitude and longitude, or neither.",
    path: ["longitude"],
  });
type Values = z.infer<typeof schema>;

function useTimezones(current: string) {
  return useMemo(() => {
    let zones: string[] = [];
    try {
      zones = Intl.supportedValuesOf("timeZone");
    } catch {
      zones = [];
    }
    return Array.from(new Set([DEFAULT_TIMEZONE, current, ...zones])).sort();
  }, [current]);
}

export function SiteDialog({
  open,
  onOpenChange,
  organizationId,
  site,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  site?: Site;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={site ? "Edit factory" : "New factory"}
      description="Reports for this factory use its timezone; readings are stored in UTC."
      size="lg"
    >
      <SiteForm organizationId={organizationId} site={site} onDone={() => onOpenChange(false)} />
    </Dialog>
  );
}

function SiteForm({ organizationId, site, onDone }: { organizationId: string; site?: Site; onDone: () => void }) {
  const router = useRouter();
  const create = useCreateSite(organizationId);
  const update = useUpdateSite(site?.id ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const timezones = useTimezones(site?.timezone ?? DEFAULT_TIMEZONE);

  const { register, handleSubmit, setError, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: site?.name ?? "",
      address: site?.address ?? "",
      latitude: site?.latitude?.toString() ?? "",
      longitude: site?.longitude?.toString() ?? "",
      timezone: site?.timezone ?? DEFAULT_TIMEZONE,
    },
  });
  const pending = create.isPending || update.isPending;

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    const body = {
      name: v.name,
      address: blankToNull(v.address),
      latitude: v.latitude === "" ? null : Number(v.latitude),
      longitude: v.longitude === "" ? null : Number(v.longitude),
      timezone: v.timezone,
    };
    try {
      if (site) {
        await update.mutateAsync(body);
        toast.success("Factory updated");
        onDone();
      } else {
        const created = await create.mutateAsync(body);
        toast.success(`${created.name} added`);
        onDone();
        router.push(`/sites/${created.id}`);
      }
    } catch (error) {
      setFormError(
        applyServerError(error, setError, ["name", "address", "latitude", "longitude", "timezone"], {
          site_name_taken: "name",
        }),
      );
    }
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={formError} />
      <Field label="Factory name" required error={formState.errors.name?.message}>
        {(p) => <Input {...p} {...register("name")} placeholder="Factory 1 Lahore" autoFocus maxLength={200} />}
      </Field>
      <Field label="Address" error={formState.errors.address?.message}>
        {(p) => <Textarea {...p} {...register("address")} rows={2} maxLength={500} placeholder="Street, city" />}
      </Field>
      <FormGrid>
        <Field label="Latitude" error={formState.errors.latitude?.message}>
          {(p) => <Input {...p} {...register("latitude")} inputMode="decimal" placeholder="31.5204" />}
        </Field>
        <Field label="Longitude" error={formState.errors.longitude?.message}>
          {(p) => <Input {...p} {...register("longitude")} inputMode="decimal" placeholder="74.3587" />}
        </Field>
      </FormGrid>
      <Field label="Timezone" required error={formState.errors.timezone?.message}>
        {(p) => (
          <Select {...p} {...register("timezone")}>
            {timezones.map((tz) => (
              <option key={tz} value={tz}>
                {tz.replaceAll("_", " ")}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" loading={pending}>
          {site ? "Save changes" : "Add factory"}
        </Button>
      </div>
    </form>
  );
}
