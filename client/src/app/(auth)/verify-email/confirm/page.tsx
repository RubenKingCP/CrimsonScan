import { Suspense } from "react";
import type { Metadata } from "next";
import ConfirmEmail from "@/components/auth/ConfirmEmail";

export const metadata: Metadata = { title: "Confirm your email · CrimsonScan" };

// The link in the verification email points here: /verify-email/confirm?token=...
// ConfirmEmail reads the token with useSearchParams, which needs a Suspense boundary.
export default function ConfirmEmailPage() {
  return (
    <Suspense fallback={null}>
      <ConfirmEmail />
    </Suspense>
  );
}
