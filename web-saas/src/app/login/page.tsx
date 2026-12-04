import type { Metadata } from "next";
import { AuthScreen } from "@/components/studio/AuthScreen";

export const metadata: Metadata = {
  title: "Sign In",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return <AuthScreen defaultMode="signin" redirectAfter="/studio" />;
}
