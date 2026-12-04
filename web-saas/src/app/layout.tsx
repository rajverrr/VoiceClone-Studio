import type { Metadata, Viewport } from "next";
import { Geist, IBM_Plex_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-geist",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://voiceclone-studio.in";

export const viewport: Viewport = {
  themeColor: "#111111",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "VoiceClone-Studio — AI Voice Cloning & Realistic Voice Generator",
    template: "%s | VoiceClone-Studio",
  },
  description:
    "Create realistic AI voice clones and generate natural speech with VoiceClone-Studio, a professional voice cloning and text-to-speech platform.",
  applicationName: "VoiceClone-Studio",
  keywords: [
    "AI voice cloning",
    "AI voice generator",
    "text to speech",
    "AI voiceover generator",
    "realistic voice synthesis",
    "voiceclone-studio",
    "voice lab",
    "accent preserving voice cloning",
  ],
  authors: [{ name: "VoiceClone-Studio" }],
  creator: "VoiceClone-Studio",
  publisher: "VoiceClone-Studio",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_URL,
    siteName: "VoiceClone-Studio",
    title: "VoiceClone-Studio — AI Voice Cloning & Realistic Voice Generator",
    description:
      "Create realistic AI voice clones and generate natural speech with VoiceClone-Studio, a professional voice cloning and text-to-speech platform.",
  },
  twitter: {
    card: "summary_large_image",
    title: "VoiceClone-Studio — AI Voice Cloning & Realistic Voice Generator",
    description:
      "Create realistic AI voice clones and generate natural speech with VoiceClone-Studio, a professional voice cloning and text-to-speech platform.",
  },
  category: "technology",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${instrumentSerif.variable} ${plexMono.variable}`}
    >
      <body className="bg-[var(--bg-primary)] text-[var(--text-primary)] antialiased selection:bg-[#FF4800] selection:text-white">
        {children}
      </body>
    </html>
  );
}
