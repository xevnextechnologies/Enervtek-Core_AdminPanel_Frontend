"use client";

import { ChevronRight, FolderTree, Move, Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/data";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, FormError, Input, Select } from "@/components/ui/form";
import { ActionMenu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { flattenZones } from "@/lib/api/lookups";
import { useCreateZone, useDeleteZone, useUpdateZone, useZones } from "@/lib/api/queries";
import type { ZoneNode } from "@/lib/api/types";
import { cn } from "@/lib/utils";

type Editing =
  | { mode: "create"; parent: ZoneNode | null }
  | { mode: "rename"; zone: ZoneNode }
  | { mode: "move"; zone: ZoneNode };

/** Every id in a zone's subtree, including itself: it can't be moved under any of them. */
function subtreeIds(zone: ZoneNode): Set<string> {
  const ids = new Set<string>([zone.id]);
  const walk = (z: ZoneNode) => z.children.forEach((c) => (ids.add(c.id), walk(c)));
  walk(zone);
  return ids;
}

export function ZoneTree({ siteId, meterCounts }: { siteId: string; meterCounts: Map<string, number> }) {
  const zones = useZones(siteId);
  const remove = useDeleteZone(siteId);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [deleting, setDeleting] = useState<ZoneNode | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  if (zones.isPending) return <TableSkeleton rows={4} cols={1} />;
  if (zones.isError) return <ErrorState error={zones.error} onRetry={() => zones.refetch()} compact />;

  const toggle = (id: string) =>
    setCollapsed((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const renderNode = (node: ZoneNode, depth: number): React.ReactNode => {
    const open = !collapsed.has(node.id);
    const meters = meterCounts.get(node.id) ?? 0;
    return (
      <li key={node.id} role="treeitem" aria-expanded={node.children.length ? open : undefined} aria-selected={false}>
        <div className="group flex items-center gap-2 rounded-lg py-1.5 pr-2 hover:bg-sunken/70" style={{ paddingLeft: depth * 22 + 8 }}>
          <button
            type="button"
            onClick={() => toggle(node.id)}
            className={cn("grid size-5 place-items-center rounded text-faint hover:text-fg", !node.children.length && "invisible")}
            aria-label={open ? `Collapse ${node.name}` : `Expand ${node.name}`}
          >
            <ChevronRight className={cn("size-4 transition-transform", open && "rotate-90")} />
          </button>
          <span className="flex-1 truncate text-[13.5px] font-medium">{node.name}</span>
          {meters > 0 && <span className="num text-[12px] text-muted">{meters} meter{meters === 1 ? "" : "s"}</span>}
          <ActionMenu label={`Actions for ${node.name}`}>
            <MenuItem icon={<Plus />} onSelect={() => setEditing({ mode: "create", parent: node })}>Add sub-zone</MenuItem>
            <MenuItem icon={<Pencil />} onSelect={() => setEditing({ mode: "rename", zone: node })}>Rename</MenuItem>
            <MenuItem icon={<Move />} onSelect={() => setEditing({ mode: "move", zone: node })}>Move</MenuItem>
            <MenuSeparator />
            <MenuItem icon={<Trash2 />} danger onSelect={() => setDeleting(node)}>Delete</MenuItem>
          </ActionMenu>
        </div>
        {open && node.children.length > 0 && <ul role="group">{node.children.map((c) => renderNode(c, depth + 1))}</ul>}
      </li>
    );
  };

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-4">
        <p className="text-[13px] text-muted">Areas of the factory, nested as deep as needed: Building → Floor → Line.</p>
        <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEditing({ mode: "create", parent: null })}>
          Add zone
        </Button>
      </div>
      {zones.data.length === 0 ? (
        <EmptyState compact icon={<FolderTree />} title="No zones yet" description="Zones group meters, e.g. “Weaving Hall”. They're optional." />
      ) : (
        <ul role="tree" aria-label="Zones" className="rounded-xl border border-line p-1.5">
          {zones.data.map((z) => renderNode(z, 0))}
        </ul>
      )}

      {editing && <ZoneDialog siteId={siteId} editing={editing} zones={zones.data} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete “${deleting?.name}”?`}
        description="Only empty zones can be deleted: move its sub-zones and meters elsewhere first."
        confirmLabel="Delete zone"
        loading={remove.isPending}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await remove.mutateAsync(deleting.id);
            toast.success("Zone deleted");
            setDeleting(null);
          } catch (error) {
            toast.error(errorMessage(error));
          }
        }}
      />
    </>
  );
}

function ZoneDialog({ siteId, editing, zones, onClose }: { siteId: string; editing: Editing; zones: ZoneNode[]; onClose: () => void }) {
  const create = useCreateZone(siteId);
  const update = useUpdateZone(siteId);
  const [name, setName] = useState(editing.mode === "rename" ? editing.zone.name : "");
  const [parent, setParent] = useState(editing.mode === "move" ? (editing.zone.parent_zone_id ?? "") : "");
  const [error, setError] = useState<string | null>(null);
  const pending = create.isPending || update.isPending;

  const options = useMemo(() => {
    const blocked = editing.mode === "move" ? subtreeIds(editing.zone) : new Set<string>();
    return flattenZones(zones).filter((z) => !blocked.has(z.id));
  }, [zones, editing]);

  const title =
    editing.mode === "create"
      ? editing.parent
        ? `Add a sub-zone to “${editing.parent.name}”`
        : "Add a zone"
      : editing.mode === "rename"
        ? "Rename zone"
        : `Move “${editing.zone.name}”`;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (editing.mode === "create") {
        if (!name.trim()) return setError("Enter a name.");
        await create.mutateAsync({ name: name.trim(), parent_zone_id: editing.parent?.id ?? null });
        toast.success("Zone added");
      } else if (editing.mode === "rename") {
        if (!name.trim()) return setError("Enter a name.");
        await update.mutateAsync({ id: editing.zone.id, name: name.trim() });
        toast.success("Zone renamed");
      } else {
        await update.mutateAsync({ id: editing.zone.id, parent_zone_id: parent || null });
        toast.success("Zone moved");
      }
      onClose();
    } catch (err) {
      setError(err instanceof ApiError && err.code === "zone_name_taken" ? "A zone with this name already exists at this level." : errorMessage(err));
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={title} size="sm">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={error} />
        {editing.mode === "move" ? (
          <Field label="New parent">
            {(p) => (
              <Select {...p} value={parent} onChange={(e) => setParent(e.target.value)} autoFocus>
                <option value="">Top level</option>
                {options.map((z) => (
                  <option key={z.id} value={z.id}>
                    {" ".repeat(z.depth)}
                    {z.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : (
          <Field label="Name" required>
            {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoFocus placeholder="Weaving Hall" />}
          </Field>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button type="submit" loading={pending}>{editing.mode === "create" ? "Add zone" : "Save"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
