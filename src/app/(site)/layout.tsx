import { AppShell } from "@/components/layout/AppShell";

/**
 * The standalone pages — /about, /projects/[slug], /experience and the rest —
 * keep the original shell (header, sidebar, terminal panel) and their URLs.
 * They stay directly shareable and indexable while `/` hosts the KARIM.OS
 * desktop. Route groups do not appear in the URL.
 */
export default function SiteLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <AppShell>{children}</AppShell>;
}
