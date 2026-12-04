import type { Metadata } from "next";
import { AuthScreen } from "@/components/studio/AuthScreen";

export const metadata: Metadata = {
  title: "Create Account",
  robots: { index: false, follow: false },
};

export default function SignupPage() {
  return <AuthScreen defaultMode="signup" redirectAfter="/studio" />;
}
