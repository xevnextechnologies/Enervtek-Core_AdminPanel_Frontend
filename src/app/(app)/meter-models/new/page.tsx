import type { Metadata } from "next";

import { NewMeterModelView } from "@/components/features/meter-models/meter-model-views";

export const metadata: Metadata = { title: "New meter model" };

export default function Page() {
  return <NewMeterModelView />;
}
