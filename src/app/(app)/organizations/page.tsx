import type { Metadata } from "next";

import { OrganizationsView } from "@/components/features/organizations/organizations-view";

export const metadata: Metadata = { title: "Companies" };

export default function Page() {
  return <OrganizationsView />;
}
