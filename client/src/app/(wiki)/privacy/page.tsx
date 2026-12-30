// client/src/app/(wiki)/privacy/page.tsx
// TO READ: static SERVER component in the (wiki) group, so it is public and the navbar still shows the user.
//  - All text lives in the SECTIONS array (readonly, as const), the JSX only maps it. Edit text there.
//  - CONTACT_EMAIL lives in lib/contact.ts, shared with the footer.
//  - LAST_UPDATED: change it every time you change the text.
import Link from "next/link";
import type { Metadata } from "next";
import type { ReactElement } from "react";
import { CONTACT_EMAIL } from "@/lib/contact";
import styles from "./page.module.css";

/** Date shown under the title. Update it when the policy changes. */
const LAST_UPDATED = "30 December 2026" as const;

/** One section of the policy: a heading and one or more short paragraphs or bullet points. */
interface PolicySection {
  readonly id: string;
  readonly heading: string;
  readonly text?: string;
  readonly points?: readonly string[];
}

const SECTIONS = [
  {
    id: "what-we-store",
    heading: "What we store",
    points: [
      "Account: your name, email address and a hashed password (we never store the plain password).",
      "Social login: if you sign in with Google or GitHub, we store the account id, name and email they give us, and from GitHub also the link to your profile picture. We do not get your password there.",
      "Scans: the URLs you scan, when you scanned them, and the findings.",
      "Code scans: the repository name, the commit that was scanned, and for each finding the file path and line numbers. We do not keep your code: it is downloaded for the scan and deleted right after.",
      "Private repositories: if you install the CrimsonScan GitHub App, we store only the installation id and the GitHub account name it belongs to. The app can only read code, only in the repositories you pick. Its access tokens last one hour and are never saved. When you open a finding, our server reads just those lines from GitHub again and does not cache them. You can disconnect on your profile page and remove the app on GitHub at any time.",
      "Logs: technical details and errors in server logs, used for security and debugging. We also use your IP address for a short time to limit repeated requests, such as login attempts.",
    ],
  },
  {
    id: "cookies",
    heading: "Cookies",
    text: "We use one session cookie (crimsonscan.sid) to keep you logged in. It is required for the app to work. We do not use advertising or tracking cookies.",
  },
  {
    id: "who-processes",
    heading: "Services we use",
    text: "Your data is handled by these providers only to run CrimsonScan:",
    points: [
      "Vercel: hosts the website.",
      "MongoDB Atlas: stores accounts and scan results.",
      "Resend: sends verification and password-reset emails.",
      "Cloudflare: protects and routes traffic to our API.",
      "Google and GitHub: only if you choose to log in with them, or to connect the CrimsonScan GitHub App for private repositories.",
    ],
  },
  {
    id: "no-selling",
    heading: "We do not sell your data",
    text: "We do not sell, rent or share your data with anyone for marketing. We only share it if the law requires it.",
  },
  {
    id: "scanning",
    heading: "Scanning rules",
    text: "Only scan websites you own or have written permission to test. Scan requests come from our server, so the scanned site will see our IP address. Scan results are visible only to your account.",
  },
  {
    id: "retention",
    heading: "How long we keep it and how to delete it",
    text: `We keep your data while your account exists. To get a copy of your data or delete your account and all its scans, email ${CONTACT_EMAIL}. We reply within 30 days. Server logs have a size limit, so the oldest entries are deleted automatically as new ones are written.`,
  },
] as const satisfies readonly PolicySection[];

export const metadata: Metadata = {
  title: "Privacy policy · CrimsonScan",
  description: "What data CrimsonScan stores, why, and how to delete it.",
};

/** /privacy: short, public privacy policy. */
export default function PrivacyPage(): ReactElement {
  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <p className={styles.eyebrow}>Legal</p>
        <h1 className={styles.title}>Privacy policy</h1>
        <p className={styles.lead}>
          CrimsonScan is a student project. We collect only what we need to run your scans and keep your account safe.
        </p>
        <p className={styles.updated}>Last updated: {LAST_UPDATED}</p>
      </header>

      {SECTIONS.map((section: PolicySection) => (
        <section key={section.id} className={styles.section} aria-labelledby={section.id}>
          <h2 id={section.id} className={styles.heading}>
            {section.heading}
          </h2>
          {section.text !== undefined && <p className={styles.text}>{section.text}</p>}
          {section.points !== undefined && (
            <ul className={styles.points}>
              {section.points.map((point: string) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          )}
        </section>
      ))}

      <footer className={styles.footer}>
        Questions? Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> or go back to the{" "}
        <Link href="/">home page</Link>.
      </footer>
    </main>
  );
}
