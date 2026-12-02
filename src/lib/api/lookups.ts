"use client";

import { useMemo } from "react";
import { MAX_PAGE, useMeterModels, useOrganizations } from "./queries";
import type { ZoneNode } from "./types";

/** id -> name for every company in scope, to label lists that only carry ids. */
export function useOrganizationNames(enabled = true) {
  const { data } = useOrganizations({ limit: MAX_PAGE }, enabled);
  return useMemo(() => new Map((data?.items ?? []).map((o) => [o.id, o.name])), [data]);
}

export function useMeterModelNames(enabled = true) {
  const { data } = useMeterModels({ limit: MAX_PAGE }, enabled);
  return useMemo(
    () => new Map((data?.items ?? []).map((m) => [m.id, `${m.manufacturer} ${m.model}`])),
    [data],
  );
}

export interface FlatZone {
  id: string;
  name: string;
  /** "Building A / Floor 1 / Line 3" */
  path: string;
  depth: number;
}

/** The zone tree as an indented list, in tree order. */
export function flattenZones(nodes: ZoneNode[], depth = 0, prefix = ""): FlatZone[] {
  return nodes.flatMap((n) => {
    const path = prefix ? `${prefix} / ${n.name}` : n.name;
    return [{ id: n.id, name: n.name, path, depth }, ...flattenZones(n.children, depth + 1, path)];
  });
}
