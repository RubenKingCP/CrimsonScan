import type { Metadata } from "next";
import Link from "next/link";
import VerifyCard from "@/components/auth/VerifyCard";
import ResendEmailButton from "@/components/auth/ResendEmailButton";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Verify your email · CrimsonScan" };

// A query param can appear twice (?email=a&email=b), so Next may give an array.
type Props = {
  searchParams: Promise<{ email?: string | string[]; from?: string | string[] }>;
};

// Keep only a single string value; ignore arrays and missing values.
function single(value: string | string[] | undefined) {
  return typeof value === "string" ? value : undefined;
}


export default async function VerifyEmailPage({ searchParams }: Props) {
  const params = await searchParams;
  const email = single(params.email)?.trim() || undefined;

  // From login no email was just sent, so don't claim we sent one and don't make them wait.
  const fromLogin = single(params.from) === "login";

  return (
    <VerifyCard
      icon="mail"
      title={fromLogin ? "Please verify your email first" : "Verify your email"}
      note="You can't start a scan until your email is verified."
    >
      {fromLogin ? (
        <p className={styles.text}>
          Your account {email ? <b>{email}</b> : null} isn&apos;t verified yet. Use the link we
          emailed you, or request a new one below.
        </p>
      ) : (
        <p className={styles.text}>
          We sent a link to {email ? <b>{email}</b> : "your email"}. Click it to activate your
          account. The link expires in 24 hours.
        </p>
      )}

      <ResendEmailButton email={email} startOnCooldown={!fromLogin} />

      <p className={styles.foot}>
        Wrong address? <Link href="/signup">Change email</Link>
      </p>
    </VerifyCard>
  );
}
