import type { Metadata } from "next";

import { DeviceDetailView } from "@/components/features/devices/device-detail-view";

export const metadata: Metadata = { title: "Device" };

export default function Page() {
  return <DeviceDetailView />;
}
