import type { Metadata } from "next";

import { OrganizationDetailView } from "@/components/features/organizations/organization-detail-view";

export const metadata: Metadata = { title: "Company" };

export default function Page() {
  return <OrganizationDetailView />;
}
