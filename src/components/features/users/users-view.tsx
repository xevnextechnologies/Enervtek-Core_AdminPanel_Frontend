"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2, UserPlus, Users } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { ActiveBadge, Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  RowLink,
  SearchInput,
  Segmented,
  Table,
  TableSkeleton,
  Td,
  Th,
} from "@/components/ui/data";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormError, FormGrid, Input, Select } from "@/components/ui/form";
import { useOrganizationNames } from "@/lib/api/lookups";
import { useCreateUser, useRoles, useUsers } from "@/lib/api/queries";
import { formatDate } from "@/lib/format";
import { applyServerError } from "@/lib/forms";
import { emptyRoleDraft, RoleFields, roleDraftError, RolePlace, toAssignment, type RoleDraft } from "./role-fields";

const LIMIT = 25;
type StatusFilter = "all" | "active" | "inactive";

export function UsersView() {
  const params = useSearchParams();
  const orgNames = useOrganizationNames();
  const roles = useRoles();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [role, setRole] = useState("");
  const [organizationId, setOrganizationId] = useState(params.get("organization") ?? "");
  const [offset, setOffset] = useState(0);
  const [creating, setCreating] = useState(false);

  const query = useUsers({
    search: search || undefined,
    is_active: status === "all" ? undefined : status === "active",
    role: role || undefined,
    organization_id: organizationId || undefined,
    limit: LIMIT,
    offset,
  });
  const filtered = Boolean(search || role || organizationId) || status !== "all";
  const reset = () => setOffset(0);

  return (
    <>
      <PageHeader
        title="Users"
        description="Accounts and the roles they hold. New users get an invitation e-mail to choose their password."
        actions={
          <Button icon={<UserPlus className="size-4" />} onClick={() => setCreating(true)}>
            Invite user
          </Button>
        }
      />
      <div className="card">
        <div className="flex flex-col gap-3 border-b border-line p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput value={search} onChange={(v) => (setSearch(v), reset())} placeholder="Name or e-mail" />
            <Segmented<StatusFilter>
              label="Account status"
              value={status}
              onChange={(v) => (setStatus(v), reset())}
              options={[
                { value: "all", label: "All" },
                { value: "active", label: "Active" },
                { value: "inactive", label: "Deactivated" },
              ]}
            />
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="sm:w-48">
              <Select aria-label="Role" value={role} onChange={(e) => (setRole(e.target.value), reset())}>
                <option value="">All roles</option>
                {roles.data?.map((r) => (
                  <option key={r.id} value={r.code}>{r.name}</option>
                ))}
              </Select>
            </div>
            <div className="sm:w-56">
              <Select aria-label="Company" value={organizationId} onChange={(e) => (setOrganizationId(e.target.value), reset())}>
                <option value="">All companies</option>
                {[...orgNames.entries()].map(([id, name]) => (
                  <option key={id} value={id}>{name}</option>
                ))}
              </Select>
            </div>
          </div>
        </div>

        {query.isPending ? (
          <TableSkeleton cols={4} />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : query.data.items.length === 0 ? (
          <EmptyState icon={<Users />} title={filtered ? "No users match" : "No users yet"} description={filtered ? "Try another filter." : undefined} />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>User</Th>
                  <Th>Roles</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Created</Th>
                </tr>
              </thead>
              <tbody className={query.isPlaceholderData ? "opacity-60" : undefined}>
                {query.data.items.map((u) => (
                  <tr key={u.id} className="hover:bg-sunken/50">
                    <Td>
                      <RowLink href={`/users/${u.id}`}>{u.full_name}</RowLink>
                      <div className="text-[12.5px] text-muted">{u.email}</div>
                    </Td>
                    <Td>
                      <div className="flex max-w-md flex-col gap-1">
                        {u.roles.length === 0 && <span className="text-faint">—</span>}
                        {u.roles.slice(0, 3).map((r) => (
                          <div key={r.id} className="flex items-center gap-2 text-[12.5px]">
                            <Badge tone={r.scope === "global" ? "info" : "brand"}>{r.role_name}</Badge>
                            <span className="truncate">
                              <RolePlace assignment={r} />
                            </span>
                          </div>
                        ))}
                        {u.roles.length > 3 && <span className="text-[12px] text-muted">+{u.roles.length - 3} more</span>}
                      </div>
                    </Td>
                    <Td>
                      <ActiveBadge active={u.is_active} off="Deactivated" />
                    </Td>
                    <Td className="text-right text-muted">{formatDate(u.created_at)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination total={query.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
          </>
        )}
      </div>
      <Dialog
        open={creating}
        onOpenChange={setCreating}
        size="lg"
        title="Invite a user"
        description="Supabase e-mails them a link to choose a password. Admins land in this panel; factory owners and operators in the customer dashboard."
      >
        <CreateUserForm onDone={() => setCreating(false)} />
      </Dialog>
    </>
  );
}

const schema = z.object({
  email: z.email("Enter a valid e-mail address.").max(254),
  full_name: z.string().trim().min(1, "Enter their name.").max(200),
  initial_password: z
    .string()
    .refine((v) => v === "" || (v.length >= 8 && v.length <= 72), "8 to 72 characters, or leave empty to send an invitation."),
});
type Values = z.infer<typeof schema>;

function CreateUserForm({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const create = useCreateUser();
  const roles = useRoles();
  const [drafts, setDrafts] = useState<RoleDraft[]>([{ ...emptyRoleDraft }]);
  const [roleErrors, setRoleErrors] = useState<(string | null)[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [usePassword, setUsePassword] = useState(false);

  const { register, handleSubmit, setError, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", full_name: "", initial_password: "" },
  });
  const scopeOf = (code: string) => roles.data?.find((r) => r.code === code)?.scope;

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    const errors = drafts.map((d) => roleDraftError(d, scopeOf));
    setRoleErrors(errors);
    if (errors.some(Boolean)) return;
    try {
      const user = await create.mutateAsync({
        email: v.email.trim().toLowerCase(),
        full_name: v.full_name,
        roles: drafts.map((d) => toAssignment(d, scopeOf(d.role))),
        ...(usePassword && v.initial_password ? { initial_password: v.initial_password } : {}),
      });
      toast.success(usePassword ? `${user.full_name} created` : `Invitation sent to ${user.email}`);
      onDone();
      router.push(`/users/${user.id}`);
    } catch (error) {
      setFormError(
        applyServerError(error, setError, ["email", "full_name", "initial_password"], {
          email_taken: "email",
          email_exists_in_auth: "email",
          initial_password_disabled: "initial_password",
        }),
      );
    }
  });

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <FormError message={formError} />
      <FormGrid>
        <Field label="Full name" required error={formState.errors.full_name?.message}>
          {(p) => <Input {...p} {...register("full_name")} maxLength={200} autoFocus autoComplete="off" />}
        </Field>
        <Field label="E-mail" required error={formState.errors.email?.message}>
          {(p) => <Input {...p} {...register("email")} type="email" maxLength={254} autoComplete="off" />}
        </Field>
      </FormGrid>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[13px] font-semibold">Roles</h3>
          {drafts.length < 20 && (
            <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setDrafts((d) => [...d, { ...emptyRoleDraft }])}>
              Another role
            </Button>
          )}
        </div>
        {drafts.map((d, i) => (
          <div key={i} className="relative rounded-xl border border-line p-4">
            {drafts.length > 1 && (
              <Button
                variant="danger-soft"
                size="icon"
                className="absolute top-2 right-2"
                aria-label={`Remove role ${i + 1}`}
                onClick={() => setDrafts((all) => all.filter((_, j) => j !== i))}
              >
                <Trash2 className="size-4" />
              </Button>
            )}
            <RoleFields value={d} onChange={(next) => setDrafts((all) => all.map((x, j) => (j === i ? next : x)))} error={roleErrors[i]} />
          </div>
        ))}
      </div>

      <details className="rounded-xl border border-line px-4 py-3" onToggle={(e) => setUsePassword((e.target as HTMLDetailsElement).open)}>
        <summary className="cursor-pointer text-[13px] font-medium">Set a password instead (development only)</summary>
        <div className="mt-3">
          <Field
            label="Initial password"
            hint="Only works when ALLOW_INITIAL_PASSWORD is on in enervtek-core. No e-mail is sent."
            error={formState.errors.initial_password?.message}
          >
            {(p) => <Input {...p} {...register("initial_password")} type="password" autoComplete="new-password" maxLength={72} />}
          </Field>
        </div>
      </details>

      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <Button variant="secondary" onClick={onDone} disabled={create.isPending}>Cancel</Button>
        <Button type="submit" loading={create.isPending}>{usePassword ? "Create user" : "Send invitation"}</Button>
      </div>
    </form>
  );
}
