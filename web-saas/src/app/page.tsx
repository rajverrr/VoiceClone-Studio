import { LandingExperience, type FaqItem } from "@/components/LandingExperience";

const FAQS: FaqItem[] = [
  {
    question: "How does AI voice cloning work on VoiceClone-Studio?",
    answer:
      "Record or upload an authorized 8 to 15 second speech sample in Voice Lab. VoiceClone-Studio extracts a clean 24 kHz reference track, transcribes it verbatim with Whisper, and synthesizes new text scripts matching the speaker's natural cadence and regional accent.",
  },
  {
    question: "Can I clone my voice directly from a video clip?",
    answer:
      "Yes. You can upload MP4, MOV, WAV, MP3, or M4A clips up to 100 MB, or record live from your microphone. You can also trim an exact timestamp window right inside Voice Lab.",
  },
  {
    question: "Which languages and accents are supported?",
    answer:
      "VoiceClone-Studio supports English, Hindi, and Auto-detect (including Hinglish code-switching), preserving regional pronunciation and speaking rhythm.",
  },
  {
    question: "How does VoiceClone-Studio verify consent and prevent misuse?",
    answer:
      "Every saved voice profile and generation job requires explicit speaker consent attestation enforced at the database and API layer. Impersonation or cloning third parties without verifiable permission is strictly prohibited.",
  },
  {
    question: "What audio formats can I export?",
    answer:
      "Every completed voiceover job provides both uncompressed 24 kHz PCM WAV and 192 kbps MP3 downloads, with interactive WaveSurfer waveform playback.",
  },
];

export default function HomePage() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://voiceclone-studio.in";
  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "VoiceClone-Studio",
      url: siteUrl,
      description: "AI voice cloning and realistic text-to-speech synthesis platform.",
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "VoiceClone-Studio",
      url: siteUrl,
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "VoiceClone-Studio — AI Voice Cloning & Realistic Voice Generator",
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Web",
      url: siteUrl,
      description:
        "Create realistic AI voice clones and generate natural speech with VoiceClone-Studio, a professional voice cloning and text-to-speech platform.",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "INR",
        description: "60 seconds free trial on signup, pay-as-you-go minute packs from ₹249.",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQS.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <LandingExperience faqs={FAQS} />
    </>
  );
}
