import type { Metadata } from "next";

import { MeterModelDetailView } from "@/components/features/meter-models/meter-model-views";

export const metadata: Metadata = { title: "Meter model" };

export default function Page() {
  return <MeterModelDetailView />;
}
