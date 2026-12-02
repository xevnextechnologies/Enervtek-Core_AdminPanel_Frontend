import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <>
      <h1 className="text-[24px] font-bold">Log in</h1>
      <p className="mt-1 mb-7 text-[14px] text-muted">Use your EnervTek system admin account.</p>
      <Suspense>
        <LoginForm />
      </Suspense>
    </>
  );
}
