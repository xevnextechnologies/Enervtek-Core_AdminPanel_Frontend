import Image from "next/image";
import { Cpu, Gauge, ShieldCheck } from "lucide-react";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <aside className="relative hidden overflow-hidden bg-sidebar p-12 text-sidebar-fg lg:flex lg:flex-col">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 -right-40 size-[520px] rounded-full bg-brand/25 blur-3xl"
        />
        <div className="relative flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-white">
            <Image src="/brand/enervtek-mark.png" alt="" width={30} height={30} priority />
          </span>
          <span className="text-[18px] font-bold tracking-tight text-white">EnervTek</span>
          <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] font-medium text-sidebar-muted">
            Admin
          </span>
        </div>

        <div className="relative mt-auto max-w-md">
          <h2 className="text-[32px] leading-tight font-bold text-white">
            Set up the platform, from company to meter.
          </h2>
          <p className="mt-3 text-[15px] text-sidebar-muted">
            Onboard customers, approve gateways as they come online, and keep every meter&apos;s
            configuration in one place.
          </p>
          <ul className="mt-8 space-y-4 text-[14px]">
            {[
              { icon: Cpu, text: "Approve ESP32 gateways and tune their intervals remotely" },
              { icon: Gauge, text: "Describe meter models once and reuse them everywhere" },
              { icon: ShieldCheck, text: "Role-based access, scoped to each company and factory" },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="grid size-8 place-items-center rounded-lg bg-white/8 text-brand-soft">
                  <Icon className="size-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative mt-12 text-[12px] text-sidebar-muted">For EnervTek staff only.</p>
      </aside>

      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="grid size-9 place-items-center rounded-lg border border-line bg-white">
              <Image src="/brand/enervtek-mark.png" alt="" width={26} height={26} priority />
            </span>
            <span className="text-[17px] font-bold tracking-tight">EnervTek Admin</span>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
