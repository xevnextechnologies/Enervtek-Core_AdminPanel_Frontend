"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormError, Input } from "@/components/ui/form";
import { useCreateOrganization, useUpdateOrganization } from "@/lib/api/queries";
import type { Organization } from "@/lib/api/types";
import { applyServerError } from "@/lib/forms";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The same rule as enervtek-core's slugify(): "ABC Textiles (Pvt.) Ltd" -> "abc-textiles-pvt-ltd". */
export function slugify(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63)
    .replace(/-+$/, "");
}

const schema = z.object({
  name: z.string().trim().min(1, "Enter the company name.").max(200),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .max(63, "At most 63 characters.")
    .refine((v) => v === "" || SLUG.test(v), "Lowercase letters, digits and single dashes only."),
});
type Values = z.infer<typeof schema>;

export function OrganizationDialog({
  open,
  onOpenChange,
  organization,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organization?: Organization;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={organization ? "Edit company" : "New company"}
      description={
        organization
          ? "The slug identifies the company in links; change it only if you need to."
          : "A customer of EnervTek. Factories, users and devices are added to it next."
      }
    >
      <OrganizationForm organization={organization} onDone={() => onOpenChange(false)} />
    </Dialog>
  );
}

function OrganizationForm({ organization, onDone }: { organization?: Organization; onDone: () => void }) {
  const router = useRouter();
  const create = useCreateOrganization();
  const update = useUpdateOrganization(organization?.id ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(Boolean(organization));

  const { register, handleSubmit, setValue, setError, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: organization?.name ?? "", slug: organization?.slug ?? "" },
  });
  const pending = create.isPending || update.isPending;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      if (organization) {
        await update.mutateAsync({ name: values.name, ...(values.slug ? { slug: values.slug } : {}) });
        toast.success("Company updated");
        onDone();
      } else {
        const created = await create.mutateAsync({ name: values.name, ...(values.slug ? { slug: values.slug } : {}) });
        toast.success(`${created.name} created`);
        onDone();
        router.push(`/organizations/${created.id}`);
      }
    } catch (error) {
      setFormError(applyServerError(error, setError, ["name", "slug"], { slug_taken: "slug" }));
    }
  });

  const nameField = register("name", {
    onChange: (e) => {
      if (!slugTouched) setValue("slug", slugify(e.target.value));
    },
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={formError} />
      <Field label="Company name" required error={formState.errors.name?.message}>
        {(p) => <Input {...p} {...nameField} placeholder="ABC Textiles" autoFocus maxLength={200} />}
      </Field>
      <Field
        label="Slug"
        hint="Made from the name; lowercase letters, digits and dashes."
        error={formState.errors.slug?.message}
      >
        {(p) => (
          <Input
            {...p}
            {...register("slug", { onChange: () => setSlugTouched(true) })}
            placeholder="abc-textiles"
            className="font-mono"
            maxLength={63}
            spellCheck={false}
          />
        )}
      </Field>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" loading={pending}>
          {organization ? "Save changes" : "Create company"}
        </Button>
      </div>
    </form>
  );
}
