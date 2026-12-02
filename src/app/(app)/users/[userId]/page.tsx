import type { Metadata } from "next";

import { UserDetailView } from "@/components/features/users/user-detail-view";

export const metadata: Metadata = { title: "User" };

export default function Page() {
  return <UserDetailView />;
}
