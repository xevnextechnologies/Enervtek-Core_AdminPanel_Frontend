"use client";

import { Pencil, Plus, ShieldOff, Trash2, UserCheck, UserX } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useMe } from "@/components/layout/session";
import { ActiveBadge, Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DetailList, EmptyState, ErrorState, PageHeader, Panel, Skeleton } from "@/components/ui/data";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, FormError, Input } from "@/components/ui/form";
import { errorMessage } from "@/lib/api/errors";
import { useAddUserRole, useRemoveUserRole, useRoles, useUpdateUser, useUser } from "@/lib/api/queries";
import type { RoleAssignment, User } from "@/lib/api/types";
import { formatDate, formatDateTime } from "@/lib/format";
import { emptyRoleDraft, RoleFields, roleDraftError, RolePlace, toAssignment, type RoleDraft } from "./role-fields";

export function UserDetailView() {
  const { userId } = useParams<{ userId: string }>();
  const query = useUser(userId);
  if (query.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  return <UserDetail user={query.data} />;
}

function UserDetail({ user }: { user: User }) {
  const me = useMe();
  const isSelf = me.id === user.id;
  const update = useUpdateUser(user.id);
  const removeRole = useRemoveUserRole(user.id);
  const [renaming, setRenaming] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [addingRole, setAddingRole] = useState(false);
  const [removing, setRemoving] = useState<RoleAssignment | null>(null);

  const setActive = async (is_active: boolean) => {
    try {
      await update.mutateAsync({ is_active });
      toast.success(is_active ? "Account reactivated" : "Account deactivated and login blocked");
      setConfirmDeactivate(false);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Users", href: "/users" }, { label: user.full_name }]}
        title={user.full_name}
        meta={
          <>
            <ActiveBadge active={user.is_active} off="Deactivated" />
            {isSelf && <Badge tone="info">You</Badge>}
          </>
        }
        description={user.email}
        actions={
          <>
            <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setRenaming(true)}>
              Rename
            </Button>
            {user.is_active ? (
              !isSelf && (
                <Button variant="secondary" icon={<UserX className="size-4" />} onClick={() => setConfirmDeactivate(true)}>
                  Deactivate
                </Button>
              )
            ) : (
              <Button icon={<UserCheck className="size-4" />} onClick={() => setActive(true)} loading={update.isPending}>
                Reactivate
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel
          title="Roles"
          description="What this person can do, and where. Only roles inside your own scope are shown."
          actions={
            <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setAddingRole(true)}>
              Add role
            </Button>
          }
          bodyClassName=""
        >
          {user.roles.length === 0 ? (
            <EmptyState compact icon={<ShieldOff />} title="No roles" description="Without a role this person can't use any EnervTek app." />
          ) : (
            <ul className="divide-y divide-line">
              {user.roles.map((r) => (
                <li key={r.id} className="flex items-center gap-4 px-5 py-3">
                  <Badge tone={r.scope === "global" ? "info" : "brand"}>{r.role_name}</Badge>
                  <div className="min-w-0 flex-1 truncate text-[13px]">
                    <RolePlace assignment={r} />
                  </div>
                  <span className="hidden text-[12px] text-faint sm:inline">since {formatDate(r.created_at)}</span>
                  <Button variant="danger-soft" size="icon" aria-label={`Remove ${r.role_name}`} onClick={() => setRemoving(r)}>
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Account">
          <DetailList
            columns={1}
            items={[
              { label: "E-mail", value: user.email },
              { label: "User ID", value: user.id, mono: true },
              { label: "Created", value: formatDateTime(user.created_at) },
              { label: "Last changed", value: formatDateTime(user.updated_at) },
            ]}
          />
        </Panel>
      </div>

      <RenameDialog user={user} open={renaming} onOpenChange={setRenaming} />
      <AddRoleDialog userId={user.id} open={addingRole} onOpenChange={setAddingRole} />
      <ConfirmDialog
        open={confirmDeactivate}
        onOpenChange={setConfirmDeactivate}
        title={`Deactivate ${user.full_name}?`}
        description="Their login is blocked in Supabase straight away, and every EnervTek app refuses them. You can reactivate them later."
        confirmLabel="Deactivate account"
        confirmText={user.email}
        loading={update.isPending}
        onConfirm={() => setActive(false)}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.role_name}?`}
        description={isSelf ? "This is your own role. If it's what lets you use this panel, you'll lose access." : "They lose the permissions of this role at this place."}
        confirmLabel="Remove role"
        loading={removeRole.isPending}
        onConfirm={async () => {
          if (!removing) return;
          try {
            await removeRole.mutateAsync(removing.id);
            toast.success("Role removed");
            setRemoving(null);
          } catch (error) {
            toast.error(errorMessage(error));
          }
        }}
      />
    </>
  );
}

function RenameDialog({ user, open, onOpenChange }: { user: User; open: boolean; onOpenChange: (o: boolean) => void }) {
  const update = useUpdateUser(user.id);
  const [name, setName] = useState(user.full_name);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setError("Enter a name.");
    if (trimmed === user.full_name) return onOpenChange(false);
    try {
      await update.mutateAsync({ full_name: trimmed });
      toast.success("Name updated");
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) {
          setName(user.full_name);
          setError(null);
        }
        onOpenChange(o);
      }}
      title="Rename user"
      size="sm"
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={error} />
        <Field label="Full name" required>
          {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoFocus />}
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={update.isPending}>Cancel</Button>
          <Button type="submit" loading={update.isPending}>Save</Button>
        </div>
      </form>
    </Dialog>
  );
}

function AddRoleDialog({ userId, open, onOpenChange }: { userId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const add = useAddUserRole(userId);
  const roles = useRoles();
  const [draft, setDraft] = useState<RoleDraft>({ ...emptyRoleDraft });
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scopeOf = (code: string) => roles.data?.find((r) => r.code === code)?.scope;

  const close = (o: boolean) => {
    if (!o) {
      setDraft({ ...emptyRoleDraft });
      setFieldError(null);
      setError(null);
    }
    onOpenChange(o);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = roleDraftError(draft, scopeOf);
    setFieldError(problem);
    if (problem) return;
    setError(null);
    try {
      await add.mutateAsync(toAssignment(draft, scopeOf(draft.role)));
      toast.success("Role added");
      close(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={close} title="Add a role" size="lg">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={error} />
        <RoleFields value={draft} onChange={setDraft} error={fieldError} />
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button variant="secondary" onClick={() => close(false)} disabled={add.isPending}>Cancel</Button>
          <Button type="submit" loading={add.isPending}>Add role</Button>
        </div>
      </form>
    </Dialog>
  );
}
