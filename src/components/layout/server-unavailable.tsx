"use client";

import { ServerCrash } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { logout } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";

export function ServerUnavailable({ message }: { message: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="grid min-h-screen place-items-center px-6">
      <div className="card max-w-md p-8 text-center">
        <div className="mx-auto mb-4 grid size-12 place-items-center rounded-xl bg-danger-bg text-danger">
          <ServerCrash className="size-6" />
        </div>
        <h1 className="text-[18px] font-semibold">Can&apos;t reach the EnervTek server</h1>
        <p className="mt-2 text-[13.5px] text-muted">{message}</p>
        <p className="mt-1 text-[12.5px] text-faint">Check that enervtek-core is running and CORE_API_URL points to it.</p>
        <div className="mt-6 flex justify-center gap-2">
          <form action={logout}>
            <Button type="submit" variant="secondary">Log out</Button>
          </form>
          <Button loading={pending} onClick={() => startTransition(() => router.refresh())}>
            Try again
          </Button>
        </div>
      </div>
    </div>
  );
}
