"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Gauge, Pencil, Plus, Save, Undo2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { useCan } from "@/components/layout/session";
import { Button, ButtonLink } from "@/components/ui/button";
import {
  DetailList,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  Panel,
  RowLink,
  SearchInput,
  Skeleton,
  Table,
  TableSkeleton,
  Td,
  Th,
} from "@/components/ui/data";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormError, FormGrid, Input, Textarea } from "@/components/ui/form";
import { ApiError, errorMessage, registerProblems } from "@/lib/api/errors";
import {
  useCreateMeterModel,
  useMeterModel,
  useMeterModels,
  useParameters,
  useReplaceRegisters,
  useUpdateMeterModel,
} from "@/lib/api/queries";
import type { MeterModel } from "@/lib/api/types";
import { formatDate, formatDateTime } from "@/lib/format";
import { applyServerError } from "@/lib/forms";
import { PERMISSIONS } from "@/lib/permissions";
import { blankToNull } from "@/lib/utils";
import { toRegisters, toRows, validate, type Problem, type RegisterRow } from "./register-map";
import { RegisterMapEditor } from "./register-map-editor";

const LIMIT = 25;

// --- List --------------------------------------------------------------------------------------

export function MeterModelsView() {
  const { platformWide } = useCan();
  const canEdit = platformWide(PERMISSIONS.meterModels);
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const query = useMeterModels({ search: search || undefined, limit: LIMIT, offset });

  return (
    <>
      <PageHeader
        title="Meter models"
        description="Energy meter products and where each reading sits in their Modbus memory. Described once, shared by every customer."
        actions={canEdit && <ButtonLink href="/meter-models/new" icon={<Plus className="size-4" />}>New meter model</ButtonLink>}
      />
      <div className="card">
        <div className="border-b border-line p-4">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setOffset(0);
            }}
            placeholder="Manufacturer or model"
          />
        </div>
        {query.isPending ? (
          <TableSkeleton cols={4} />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : query.data.items.length === 0 ? (
          <EmptyState
            icon={<Gauge />}
            title={search ? "No models match" : "No meter models yet"}
            description={search ? "Try another search." : "Add the first one from the meter's Modbus manual, e.g. Selec MFM384."}
            action={!search && canEdit ? <ButtonLink href="/meter-models/new" icon={<Plus className="size-4" />}>New meter model</ButtonLink> : undefined}
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Model</Th>
                  <Th>Description</Th>
                  <Th>Max read</Th>
                  <Th className="text-right">Updated</Th>
                </tr>
              </thead>
              <tbody className={query.isPlaceholderData ? "opacity-60" : undefined}>
                {query.data.items.map((m) => (
                  <tr key={m.id} className="hover:bg-sunken/50">
                    <Td>
                      <RowLink href={`/meter-models/${m.id}`}>
                        {m.manufacturer} {m.model}
                      </RowLink>
                    </Td>
                    <Td className="max-w-md truncate text-muted">{m.description ?? "—"}</Td>
                    <Td className="num text-muted">{m.max_read_registers} registers</Td>
                    <Td className="text-right text-muted">{formatDate(m.updated_at)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination total={query.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
          </>
        )}
      </div>
    </>
  );
}

// --- Details form ------------------------------------------------------------------------------

const detailsSchema = z.object({
  manufacturer: z.string().trim().min(1, "Required.").max(100),
  model: z.string().trim().min(1, "Required.").max(100),
  description: z.string().trim().max(1000),
  max_read_registers: z.coerce.number<string>().int("A whole number.").min(1, "At least 1.").max(125, "Modbus allows at most 125."),
});
type DetailsInput = z.input<typeof detailsSchema>;
type DetailsOutput = z.output<typeof detailsSchema>;

function detailsDefaults(m?: MeterModel): DetailsInput {
  return {
    manufacturer: m?.manufacturer ?? "",
    model: m?.model ?? "",
    description: m?.description ?? "",
    max_read_registers: String(m?.max_read_registers ?? 100),
  };
}

function DetailsFields({ form }: { form: ReturnType<typeof useForm<DetailsInput, unknown, DetailsOutput>> }) {
  const { register, formState } = form;
  const e = formState.errors;
  return (
    <div className="space-y-4">
      <FormGrid>
        <Field label="Manufacturer" required error={e.manufacturer?.message}>
          {(p) => <Input {...p} {...register("manufacturer")} maxLength={100} placeholder="Selec" autoFocus />}
        </Field>
        <Field label="Model" required error={e.model?.message}>
          {(p) => <Input {...p} {...register("model")} maxLength={100} placeholder="MFM384" />}
        </Field>
      </FormGrid>
      <Field
        label="Max registers per read"
        hint="The most registers the meter returns in one request (Modbus allows 125). The gateway groups reads up to this."
        error={e.max_read_registers?.message}
      >
        {(p) => <Input {...p} {...register("max_read_registers")} type="number" min={1} max={125} inputMode="numeric" className="sm:w-40" />}
      </Field>
      <Field label="Description" error={e.description?.message}>
        {(p) => <Textarea {...p} {...register("description")} maxLength={1000} rows={2} placeholder="Three-phase multifunction meter, RS-485 Modbus RTU" />}
      </Field>
    </div>
  );
}

// --- Create ------------------------------------------------------------------------------------

export function NewMeterModelView() {
  const router = useRouter();
  const create = useCreateMeterModel();
  const parameters = useParameters();
  const known = useMemo(() => new Set((parameters.data ?? []).map((p) => p.code)), [parameters.data]);
  const [rows, setRows] = useState<RegisterRow[]>([]);
  const [serverProblems, setServerProblems] = useState<Problem[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const form = useForm<DetailsInput, unknown, DetailsOutput>({ resolver: zodResolver(detailsSchema), defaultValues: detailsDefaults() });
  const maxReadInput = useWatch({ control: form.control, name: "max_read_registers" });
  const maxRead = Number(maxReadInput) || 125;
  const problems = useMemo(() => validate(rows, maxRead, known), [rows, maxRead, known]);

  const onSubmit = form.handleSubmit(async (details) => {
    setSubmitted(true);
    setFormError(null);
    setServerProblems([]);
    if (problems.length) {
      setFormError("Fix the problems in the register map first.");
      return;
    }
    try {
      const created = await create.mutateAsync({
        manufacturer: details.manufacturer,
        model: details.model,
        description: blankToNull(details.description),
        max_read_registers: details.max_read_registers,
        registers: toRegisters(rows),
      });
      toast.success(`${created.manufacturer} ${created.model} created`);
      router.push(`/meter-models/${created.id}`);
    } catch (error) {
      setServerProblems(registerProblems(error));
      setFormError(applyServerError(error, form.setError, ["manufacturer", "model", "description", "max_read_registers"], { meter_model_exists: "model" }));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <PageHeader
        crumbs={[{ label: "Meter models", href: "/meter-models" }, { label: "New" }]}
        title="New meter model"
        description="Copy the register table from the meter's Modbus manual. Every meter model must map at least ua and ia; three-phase meters need ub, uc, ib and ic too."
        actions={
          <>
            <ButtonLink href="/meter-models" variant="secondary">Cancel</ButtonLink>
            <Button type="submit" loading={create.isPending} icon={<Save className="size-4" />}>
              Create model
            </Button>
          </>
        }
      />
      <div className="space-y-6">
        <FormError message={formError} />
        <Panel title="Details">
          <DetailsFields form={form} />
        </Panel>
        <Panel title="Register map" description="Where each reading lives in the meter's memory, and how to decode it.">
          <RegisterMapEditor
            rows={rows}
            onChange={(next) => {
              setRows(next);
              setServerProblems([]);
            }}
            problems={[...(submitted || rows.length ? problems : []), ...serverProblems]}
            onImportDetails={(d) => {
              const opts = { shouldDirty: true, shouldValidate: true } as const;
              if (d.manufacturer !== undefined) form.setValue("manufacturer", d.manufacturer, opts);
              if (d.model !== undefined) form.setValue("model", d.model, opts);
              if (d.description !== undefined) form.setValue("description", d.description ?? "", opts);
              if (d.max_read_registers !== undefined) form.setValue("max_read_registers", String(d.max_read_registers), opts);
            }}
          />
        </Panel>
      </div>
    </form>
  );
}

// --- Detail ------------------------------------------------------------------------------------

export function MeterModelDetailView() {
  const { modelId } = useParams<{ modelId: string }>();
  const { platformWide } = useCan();
  const canEdit = platformWide(PERMISSIONS.meterModels);
  const query = useMeterModel(modelId);
  const replace = useReplaceRegisters(modelId);
  const parameters = useParameters();
  const known = useMemo(() => new Set((parameters.data ?? []).map((p) => p.code)), [parameters.data]);

  const [rows, setRows] = useState<RegisterRow[] | null>(null);
  const [serverProblems, setServerProblems] = useState<Problem[]>([]);
  const [mapError, setMapError] = useState<string | null>(null);
  const [editingDetails, setEditingDetails] = useState(false);

  const saved = query.data?.registers;
  const savedRows = useMemo(() => (saved ? toRows(saved) : []), [saved]);
  const current = rows ?? savedRows;
  const dirty = rows !== null;
  const problems = useMemo(
    () => (query.data ? validate(current, query.data.max_read_registers, known) : []),
    [current, query.data, known],
  );

  // Warn before leaving with unsaved register changes.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  if (query.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const m = query.data;

  const save = async () => {
    setMapError(null);
    setServerProblems([]);
    if (problems.length) {
      setMapError("Fix the problems in the register map first.");
      return;
    }
    try {
      await replace.mutateAsync(toRegisters(current));
      setRows(null);
      toast.success("Register map saved. Gateways pick it up on their next config update.");
    } catch (error) {
      setServerProblems(registerProblems(error));
      if (error instanceof ApiError && error.code === "register_map_breaks_meters") {
        const missing = (error.details.missing_parameters as string[] | undefined)?.join(", ");
        const count = error.details.three_phase_meters;
        setMapError(`${count} active three-phase meter${count === 1 ? "" : "s"} use this model and need ${missing}. Keep those parameters mapped.`);
      } else {
        setMapError(errorMessage(error));
      }
    }
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Meter models", href: "/meter-models" }, { label: `${m.manufacturer} ${m.model}` }]}
        title={`${m.manufacturer} ${m.model}`}
        description={m.description ?? undefined}
        actions={
          canEdit && (
            <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setEditingDetails(true)}>
              Edit details
            </Button>
          )
        }
      />

      <div className="space-y-6">
        <Panel>
          <DetailList
            columns={3}
            items={[
              { label: "Max registers per read", value: m.max_read_registers },
              { label: "Created", value: formatDateTime(m.created_at) },
              { label: "Last changed", value: formatDateTime(m.updated_at) },
            ]}
          />
        </Panel>

        <Panel
          title="Register map"
          description={
            canEdit
              ? "Saving replaces the whole map. Every gateway reading a meter of this model fetches the new map after its next upload."
              : "Only platform-wide admins can change shared meter models."
          }
          actions={
            canEdit &&
            dirty && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Undo2 className="size-4" />}
                  onClick={() => {
                    setRows(null);
                    setServerProblems([]);
                    setMapError(null);
                  }}
                  disabled={replace.isPending}
                >
                  Discard
                </Button>
                <Button size="sm" icon={<Save className="size-4" />} onClick={save} loading={replace.isPending}>
                  Save map
                </Button>
              </>
            )
          }
        >
          <div className="space-y-3">
            <FormError message={mapError} />
            <RegisterMapEditor
              rows={current}
              onChange={(next) => {
                setRows(next);
                setServerProblems([]);
              }}
              problems={[...(dirty ? problems : []), ...serverProblems]}
              readOnly={!canEdit}
            />
          </div>
        </Panel>
      </div>

      <EditDetailsDialog model={m} open={editingDetails} onOpenChange={setEditingDetails} />
    </>
  );
}

function EditDetailsDialog({ model, open, onOpenChange }: { model: MeterModel; open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Edit meter model" size="lg">
      <EditDetailsForm model={model} onDone={() => onOpenChange(false)} />
    </Dialog>
  );
}

function EditDetailsForm({ model, onDone }: { model: MeterModel; onDone: () => void }) {
  const update = useUpdateMeterModel(model.id);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<DetailsInput, unknown, DetailsOutput>({ resolver: zodResolver(detailsSchema), defaultValues: detailsDefaults(model) });

  const onSubmit = form.handleSubmit(async (v) => {
    setFormError(null);
    const body = {
      ...(v.manufacturer !== model.manufacturer ? { manufacturer: v.manufacturer } : {}),
      ...(v.model !== model.model ? { model: v.model } : {}),
      ...(blankToNull(v.description) !== model.description ? { description: blankToNull(v.description) } : {}),
      ...(v.max_read_registers !== model.max_read_registers ? { max_read_registers: v.max_read_registers } : {}),
    };
    if (!Object.keys(body).length) return onDone();
    try {
      await update.mutateAsync(body);
      toast.success("Meter model updated");
      onDone();
    } catch (error) {
      const problems = registerProblems(error);
      setFormError(
        problems.length
          ? `The current register map doesn't fit this read size: ${problems[0].message}`
          : applyServerError(error, form.setError, ["manufacturer", "model", "description", "max_read_registers"], { meter_model_exists: "model" }),
      );
    }
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormError message={formError} />
      <DetailsFields form={form} />
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onDone} disabled={update.isPending}>Cancel</Button>
        <Button type="submit" loading={update.isPending}>Save changes</Button>
      </div>
    </form>
  );
}
