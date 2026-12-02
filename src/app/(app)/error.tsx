"use client";

import { AlertTriangle } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Catches rendering errors inside the app shell; the sidebar stays usable. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
      <div className="mx-auto mb-4 grid size-12 place-items-center rounded-xl bg-danger-bg text-danger">
        <AlertTriangle className="size-6" />
      </div>
      <h1 className="text-[18px] font-semibold">Something went wrong on this page</h1>
      <p className="mt-2 text-[13.5px] text-muted">
        Try again. If it keeps happening, reload the page.
        {error.digest && <span className="mt-1 block font-mono text-[12px] text-faint">Reference: {error.digest}</span>}
      </p>
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </div>
  );
}
