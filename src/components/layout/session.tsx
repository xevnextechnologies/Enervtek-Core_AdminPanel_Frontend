"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Me } from "@/lib/api/types";
import { can, isPlatformWide, type Permission } from "@/lib/permissions";

const SessionContext = createContext<Me | null>(null);

export function SessionProvider({ me, children }: { me: Me; children: ReactNode }) {
  return <SessionContext value={me}>{children}</SessionContext>;
}

export function useMe(): Me {
  const me = useContext(SessionContext);
  if (!me) throw new Error("useMe must be used inside SessionProvider");
  return me;
}

/** UI-only permission check; enervtek-core enforces permissions itself. */
export function useCan() {
  const me = useMe();
  return {
    can: (p: Permission) => can(me, p),
    platformWide: (p: Permission) => isPlatformWide(me, p),
  };
}
