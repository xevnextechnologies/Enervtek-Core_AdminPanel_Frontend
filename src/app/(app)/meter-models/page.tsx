import type { Metadata } from "next";

import { MeterModelsView } from "@/components/features/meter-models/meter-model-views";

export const metadata: Metadata = { title: "Meter models" };

export default function Page() {
  return <MeterModelsView />;
}
