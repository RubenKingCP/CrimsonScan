"use client";

import Link from "next/link";
import Logo from "@/components/layout/Logo";
import { usePathname } from "next/navigation";
import ProfileMenu from "@/components/layout/ProfileMenu";
import styles from "./AppNavbar.module.css";
import { User } from "@/types/user";

const LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/scans", label: "Scans" },
  { href: "/learn", label: "OWASP guide" },
];

export default function AppNavbar({user}: {user: User}) {
  const pathname = usePathname();

  return (
    <header className={styles.nav}>
      <Link href="/dashboard" className={styles.logo} aria-label="CrimsonScan dashboard">
        <Logo />
      </Link>

      <nav className={styles.links} aria-label="Main navigation">
        {LINKS.map(({ href, label }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={active ? styles.active : undefined}
              aria-current={active ? "page" : undefined}
            >
              {label}
            </Link>
          );
        })}
      </nav>

      <div className={styles.actions}>
        <Link href="/scans/new" className={styles.newScan}>
          <span aria-hidden="true">+</span> New scan
        </Link>
        <ProfileMenu user={user} />
      </div>
    </header>
  );
}
