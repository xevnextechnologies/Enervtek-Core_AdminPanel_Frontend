import { Suspense } from "react";
import { SessionGate } from "@/components/layout/session-gate";

/**
 * Every page in this group needs an admin session. The session is read per request, so it
 * sits behind a Suspense boundary (Cache Components); the fallback is a quiet shell.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <SessionGate>{children}</SessionGate>
    </Suspense>
  );
}

function ShellFallback() {
  return (
    <div className="flex min-h-screen" role="status" aria-label="Loading">
      <div className="hidden w-[232px] shrink-0 bg-sidebar lg:block" />
      <div className="flex-1">
        <div className="h-16 border-b border-line" />
        <div className="mx-auto max-w-[1400px] space-y-4 px-8 py-8">
          <div className="h-8 w-64 animate-pulse rounded-md bg-sunken" />
          <div className="h-4 w-96 animate-pulse rounded-md bg-sunken" />
          <div className="mt-8 h-64 animate-pulse rounded-xl bg-sunken" />
        </div>
      </div>
    </div>
  );
}
