"use client";

import { usePathname } from "next/navigation";
import styles from "./SplitSideText.module.css";

// Layouts don't get page props, so pick the side text from the URL.
const texts: Record<string, { heading: string; text: string }> = {
  "/login": {
    heading: "Welcome back.",
    text: "See what we found in your scans and how many issues you've already fixed.",
  },
  "/signup": {
    heading: "Create an account in a minute.",
    text: "With GitHub or Google you're in right away. With email, we send you a confirmation link.",
  },
};

export default function SplitSideText() {
  const pathname = usePathname();
  const { heading, text } = texts[pathname] ?? texts["/login"];

  return (
    <div>
      <h2 className={styles.heading}>{heading}</h2>
      <p className={styles.text}>{text}</p>
    </div>
  );
}
