import type { Metadata } from "next";

import { WorkshopPage } from "@/components/workshop/WorkshopPage";

export const metadata: Metadata = {
  title: "Workshop",
  description: "A 3D workbench — click the computer to boot into KARIM.OS.",
  alternates: { canonical: "/workshop" },
  // The room's assets ship only where their licences allow; until then the
  // page is not offered to search engines.
  robots: { index: false, follow: true },
};

export default function Page() {
  return <WorkshopPage />;
}
