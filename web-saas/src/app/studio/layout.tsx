import type { Metadata } from "next";
import { AppShell } from "@/components/studio/AppShell";
import { StudioProvider } from "@/components/studio/StudioContext";

export const metadata: Metadata = {
  title: "Voice Lab Studio",
  robots: {
    index: false,
    follow: false,
  },
};

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <StudioProvider>
      <AppShell>{children}</AppShell>
    </StudioProvider>
  );
}
