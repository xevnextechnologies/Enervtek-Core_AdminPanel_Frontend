"use client";

import { Building2, Plus } from "lucide-react";
import { useState } from "react";
import { useCan } from "@/components/layout/session";
import { ActiveBadge } from "@/components/ui/badge";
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
import { useOrganizations } from "@/lib/api/queries";
import { formatDate } from "@/lib/format";
import { PERMISSIONS } from "@/lib/permissions";
import { OrganizationDialog } from "./organization-form";

const LIMIT = 25;
type StatusFilter = "all" | "active" | "suspended";

export function OrganizationsView() {
  const { platformWide } = useCan();
  const canCreate = platformWide(PERMISSIONS.organizations);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [offset, setOffset] = useState(0);
  const [creating, setCreating] = useState(false);

  const query = useOrganizations({
    search: search || undefined,
    is_active: status === "all" ? undefined : status === "active",
    limit: LIMIT,
    offset,
  });

  const filtered = Boolean(search) || status !== "all";

  return (
    <>
      <PageHeader
        title="Companies"
        description="Customers on the EnervTek platform. Open one to manage its factories."
        actions={
          canCreate && (
            <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
              New company
            </Button>
          )
        }
      />

      <div className="card">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setOffset(0);
            }}
            placeholder="Search name or slug"
          />
          <Segmented<StatusFilter>
            label="Status"
            value={status}
            onChange={(v) => {
              setStatus(v);
              setOffset(0);
            }}
            options={[
              { value: "all", label: "All" },
              { value: "active", label: "Active" },
              { value: "suspended", label: "Suspended" },
            ]}
          />
        </div>

        {query.isPending ? (
          <TableSkeleton cols={4} />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : query.data.items.length === 0 ? (
          <EmptyState
            icon={<Building2 />}
            title={filtered ? "No companies match" : "No companies yet"}
            description={
              filtered
                ? "Try a different search or filter."
                : "Add your first customer to start setting up factories and meters."
            }
            action={
              !filtered && canCreate ? (
                <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
                  New company
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Company</Th>
                  <Th>Slug</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Created</Th>
                </tr>
              </thead>
              <tbody className={query.isPlaceholderData ? "opacity-60" : undefined}>
                {query.data.items.map((org) => (
                  <tr key={org.id} className="hover:bg-sunken/50">
                    <Td>
                      <RowLink href={`/organizations/${org.id}`}>{org.name}</RowLink>
                    </Td>
                    <Td className="font-mono text-[12.5px] text-muted">{org.slug}</Td>
                    <Td>
                      <ActiveBadge active={org.is_active} off="Suspended" />
                    </Td>
                    <Td className="text-right text-muted">{formatDate(org.created_at)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination total={query.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
          </>
        )}
      </div>

      <OrganizationDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
