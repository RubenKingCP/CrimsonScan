
import type { Metadata } from "next";
import Link from "next/link";
import OAuthButtons from "@/components/auth/OAuthButtons";
import SignupForm from "@/components/auth/SignupForm";
import styles from "@/app/(auth)/auth.module.css";
 
export const metadata: Metadata = {
  title: "Sign up · CrimsonScan",
};
 
// Only the right-hand form. The side panel comes from (split)/layout.tsx.
export default function SignupPage() {
  return (
    <div className={styles.box}>
      <h1 className={styles.title}>Sign up</h1>
      <p className={styles.sub}>GitHub also lets us find the exact line of code.</p>
 
      <OAuthButtons variant="row" />
 
      <div className={styles.or}>or with email</div>
 
      <SignupForm />
 
      <p className={styles.foot}>
        Already have an account? <Link href="/login">Log in</Link>
      </p>
    </div>
  );
}
 
