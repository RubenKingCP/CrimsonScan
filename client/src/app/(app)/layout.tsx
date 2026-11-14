import AppNavbar from "@/components/layout/AppNavbar";

// Every logged-in page (dashboard, scans, sites, OWASP guide) gets the navbar.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppNavbar />
      <main>{children}</main>
    </>
  );
}
