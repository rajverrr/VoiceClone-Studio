import type { Metadata } from "next";
import { AuthScreen } from "@/components/studio/AuthScreen";

export const metadata: Metadata = {
  title: "Forgot Password",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return <AuthScreen defaultMode="forgot" redirectAfter="/studio" />;
}
