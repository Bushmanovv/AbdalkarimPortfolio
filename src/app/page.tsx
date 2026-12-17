import { Desktop } from "@/components/os/Desktop";

/**
 * `/` — KARIM.OS, Desktop Edition.
 *
 * The desktop is server-rendered in full (bars, icons, Welcome window), so the
 * first paint is real, indexable content and the boot cinematic has a painted
 * interface to reassemble into. Metadata is inherited from the root layout.
 * Every section keeps its own standalone, shareable URL (/about, /projects/…).
 */
export default function DesktopPage() {
  return <Desktop />;
}
