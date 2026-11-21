import { redirect } from "next/navigation";

// /reset-password on its own has nothing to show: the real page is /reset-password/confirm.
export default function ResetPasswordIndex() {
  redirect("/forgot-password");
}
