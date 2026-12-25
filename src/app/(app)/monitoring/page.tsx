import type { Metadata } from "next";

import { MonitoringView } from "@/components/features/monitoring/monitoring-view";

export const metadata: Metadata = { title: "Monitoring" };

export default function Page() {
  return <MonitoringView />;
}
