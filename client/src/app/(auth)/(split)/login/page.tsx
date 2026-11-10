
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import OAuthButtons from "@/components/auth/OAuthButtons";
import LoginForm from "@/components/auth/LoginForm";
import styles from "@/app/(auth)/auth.module.css";
 
export const metadata: Metadata = {
  title: "Log in · CrimsonScan",
};
 
// Only the right-hand form. The side panel comes from (split)/layout.tsx.
export default function LoginPage() {
  return (
    <div className={styles.box}>
      <h1 className={styles.title}>Log in</h1>
      <p className={styles.sub}>Choose how you want to sign in.</p>
 
      <OAuthButtons variant="stacked" />
 
      <div className={styles.or}>or with email</div>
 
      {/* LoginForm reads ?error= and ?next= from the URL, so Next.js needs a Suspense boundary */}
      <Suspense>
        <LoginForm />
      </Suspense>
 
      <p className={styles.foot}>
        Don&apos;t have an account? <Link href="/signup">Sign up</Link>
      </p>
    </div>
  );
}
 
