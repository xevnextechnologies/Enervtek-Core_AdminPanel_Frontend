"use client";

import { Badge } from "@/components/ui/badge";
import { Field, FormGrid, Select } from "@/components/ui/form";
import { useOrganizationNames } from "@/lib/api/lookups";
import { MAX_PAGE, useOrganizations, useRoles, useSite, useSites } from "@/lib/api/queries";
import type { RoleAssignment, RoleAssignmentInput } from "@/lib/api/types";

export interface RoleDraft {
  role: string;
  organization_id: string;
  site_id: string;
}

export const emptyRoleDraft: RoleDraft = { role: "", organization_id: "", site_id: "" };

/** Check a draft against the role's scope; returns a message or null. */
export function roleDraftError(draft: RoleDraft, scopeOf: (code: string) => string | undefined): string | null {
  if (!draft.role) return "Choose a role.";
  const scope = scopeOf(draft.role);
  if (scope === "tenant" && !draft.organization_id) return "This role is given for a company: choose one.";
  return null;
}

export function toAssignment(draft: RoleDraft, scope: string | undefined): RoleAssignmentInput {
  if (scope === "global") return { role: draft.role };
  return {
    role: draft.role,
    organization_id: draft.organization_id || null,
    site_id: draft.site_id || null,
  };
}

/**
 * Pick a role and, for company roles, where it applies: a whole company or one factory.
 * Global roles (system admin) apply to the whole platform.
 */
export function RoleFields({ value, onChange, error }: { value: RoleDraft; onChange: (v: RoleDraft) => void; error?: string | null }) {
  const roles = useRoles();
  const orgs = useOrganizations({ limit: MAX_PAGE });
  const sites = useSites(value.organization_id || null, { limit: MAX_PAGE });
  const role = roles.data?.find((r) => r.code === value.role);

  return (
    <div className="space-y-3">
      <Field label="Role" required error={error ?? undefined} hint={role?.description ?? undefined}>
        {(p) => (
          <Select {...p} value={value.role} onChange={(e) => onChange({ ...emptyRoleDraft, role: e.target.value })}>
            <option value="">{roles.isPending ? "Loading…" : "Choose a role"}</option>
            {roles.data?.map((r) => (
              <option key={r.id} value={r.code}>
                {r.name}
                {r.scope === "global" ? " (whole platform)" : ""}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {role?.scope === "tenant" && (
        <FormGrid>
          <Field label="Company" required>
            {(p) => (
              <Select {...p} value={value.organization_id} onChange={(e) => onChange({ ...value, organization_id: e.target.value, site_id: "" })}>
                <option value="">Choose a company</option>
                {orgs.data?.items.map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Factory" hint="Leave as “All factories” for the whole company.">
            {(p) => (
              <Select {...p} value={value.site_id} onChange={(e) => onChange({ ...value, site_id: e.target.value })} disabled={!value.organization_id}>
                <option value="">All factories</option>
                {sites.data?.items.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </Select>
            )}
          </Field>
        </FormGrid>
      )}
      {role && role.permissions.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {role.permissions.map((p) => (
            <Badge key={p} className="font-mono text-[11px]">{p}</Badge>
          ))}
        </div>
      )}
    </div>
  );
}

function SiteName({ id }: { id: string }) {
  const site = useSite(id);
  return <>{site.data?.name ?? "a factory"}</>;
}

/** Where a role assignment applies, in words. */
export function RolePlace({ assignment }: { assignment: Pick<RoleAssignment, "organization_id" | "site_id" | "scope"> }) {
  const orgNames = useOrganizationNames();
  if (!assignment.organization_id) return <span className="text-muted">Whole platform</span>;
  const org = orgNames.get(assignment.organization_id) ?? "A company";
  return (
    <span className="text-muted">
      {org}
      {assignment.site_id ? (
        <>
          {" · "}
          <SiteName id={assignment.site_id} />
        </>
      ) : (
        " · all factories"
      )}
    </span>
  );
}
