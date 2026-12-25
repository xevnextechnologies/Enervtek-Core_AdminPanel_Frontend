import type { Metadata } from "next";

import { FirmwareView } from "@/components/features/firmware/firmware-view";

export const metadata: Metadata = { title: "Firmware" };

export default function Page() {
  return <FirmwareView />;
}
