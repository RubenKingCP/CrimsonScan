import type { Metadata } from "next";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "CrimsonScan",
  description: "Σάρωση ιστοσελίδων για τα κενά ασφαλείας του OWASP Top 10",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="el">
      <body>{children}</body>
    </html>
  );
}
