"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { logout } from "@/api/auth";
import { initials } from "@/lib/format";
import styles from "./ProfileMenu.module.css";
import { User } from "@/types/user";

export default function ProfileMenu({user}: {user: User}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Close on click outside or Escape.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout(); // POST /auth/logout -> 204
    } finally {
      router.replace("/login");
      router.refresh(); // refresh the layout so it doesn't show the old user
    }
  }

  return (
    <div className={styles.root} ref={rootRef}>
      <button
        type="button"
        className={styles.trigger}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <span className={styles.avatar} aria-hidden="true">
          {user ? initials(user.name) : ""}
        </span>
        <span className={styles.who}>
          <span className={styles.name}>{user?.name ?? "…"}</span>
          <span className={styles.email}>{user?.email}</span>
        </span>
        <span className={styles.caret} aria-hidden="true">
          {open ? "▴" : "▾"}
        </span>
      </button>

      {open && (
        <div className={styles.menu} role="menu">
          <Link href="/profile" className={styles.item} role="menuitem">
            My profile
          </Link>
          <Link href="/settings/accounts" className={styles.item} role="menuitem">
            Connected accounts
            <span className={styles.hint}>GitHub — · Google —</span>
          </Link>
          <Link href="/settings" className={styles.item} role="menuitem">
            Settings
          </Link>
          <div className={styles.divider} />
          <button
            type="button"
            className={`${styles.item} ${styles.logout}`}
            role="menuitem"
            onClick={handleLogout}
            disabled={loggingOut}
          >
            {loggingOut ? "Logging out…" : "Log out"}
          </button>
        </div>
      )}
    </div>
  );
}
