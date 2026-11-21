import type { Metadata } from "next";
import ResetPassword from "@/components/auth/ResetPassword";

export const metadata: Metadata = {
  title: "Reset your password · CrimsonScan",
  // The token is in this page's URL. no-referrer stops the browser from sending
  // the full URL (token included) to other sites in the Referer header.
  referrer: "no-referrer",
};

// A query param can appear twice (?token=a&token=b), so Next may give an array.
type Props = {
  searchParams: Promise<{ token?: string | string[] }>;
};

// The link in the reset email points here: /reset-password/confirm?token=...
// Server component: it reads the token and passes it down as a prop,
// so no useSearchParams and no Suspense are needed.
export default async function ResetPasswordPage({ searchParams }: Props) {
  const { token } = await searchParams;
  return <ResetPassword token={typeof token === "string" ? token : undefined} />;
}
