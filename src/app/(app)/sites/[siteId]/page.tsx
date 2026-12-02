import type { Metadata } from "next";

import { SiteDetailView } from "@/components/features/sites/site-detail-view";

export const metadata: Metadata = { title: "Factory" };

export default function Page() {
  return <SiteDetailView />;
}
