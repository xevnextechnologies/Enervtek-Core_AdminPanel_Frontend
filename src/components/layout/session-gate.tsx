import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { fetchMe } from "@/lib/core/server";
import { AppShell } from "./app-shell";
import { ServerUnavailable } from "./server-unavailable";
import { SessionProvider } from "./session";

const SIGN_OUT_REASONS: Record<string, string> = {
  forbidden: "no_access",
  unknown_user: "unknown_user",
  inactive_user: "inactive_user",
};

/**
 * Loads the logged-in admin from enervtek-core (`GET /me`) on the server, so the app never
 * renders for someone the backend would refuse. Their permissions decide what the UI shows.
 */
export async function SessionGate({ children }: { children: ReactNode }) {
  const me = await fetchMe();

  if (!me.ok) {
    if (me.status === 401 && me.code in SIGN_OUT_REASONS) {
      redirect(`/auth/signout?reason=${SIGN_OUT_REASONS[me.code]}`);
    }
    if (me.status === 401) redirect("/auth/signout?reason=session_expired");
    if (me.status === 403) redirect("/auth/signout?reason=no_access");
    return <ServerUnavailable message={me.message} />;
  }

  return (
    <SessionProvider me={me.data}>
      <AppShell>{children}</AppShell>
    </SessionProvider>
  );
}
