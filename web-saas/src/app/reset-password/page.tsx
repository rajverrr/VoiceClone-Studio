import type { Metadata } from "next";
import { AuthScreen } from "@/components/studio/AuthScreen";

export const metadata: Metadata = {
  title: "Reset Password",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return <AuthScreen defaultMode="reset" redirectAfter="/studio" />;
}
