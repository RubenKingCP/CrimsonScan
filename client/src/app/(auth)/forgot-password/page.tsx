import type { Metadata } from "next";
import ForgotPassword from "@/components/auth/ForgotPassword";

export const metadata: Metadata = { title: "Forgot password · CrimsonScan" };

// Linked from "Forgot password?" on the login form.
export default function ForgotPasswordPage() {
  return <ForgotPassword />;
}
