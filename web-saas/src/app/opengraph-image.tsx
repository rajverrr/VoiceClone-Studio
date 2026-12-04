import { ImageResponse } from "next/og";

export const alt = "VoiceClone-Studio — AI voice cloning and text to speech";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", padding: "54px 64px", color: "#f4f3ed", background: "radial-gradient(ellipse at 64% 58%, #252e27 0%, #11140f 52%, #0b0e0b 100%)", display: "flex", flexDirection: "column", justifyContent: "space-between", fontFamily: "Arial, sans-serif", overflow: "hidden" }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "17px", letterSpacing: "-.04em", fontWeight: 700 }}><span>VOICECLONE-STUDIO.</span><span style={{ color: "#b6bbb1", fontSize: "12px", letterSpacing: ".1em", fontWeight: 400 }}>YOUR VOICE. YOUR STORY.</span></div>
      <div style={{ display: "flex", flexDirection: "column", position: "relative" }}>
        <div style={{ position: "absolute", width: "980px", height: "160px", left: "170px", top: "-20px", borderRadius: "50%", borderTop: "42px solid rgba(102,140,180,.62)", transform: "rotate(-9deg)", filter: "blur(16px)" }} />
        <div style={{ display: "flex", flexDirection: "column", fontSize: "84px", lineHeight: ".9", letterSpacing: "-.075em", position: "relative" }}><span>Create human-like voices with</span><span style={{ color: "#ff5b35" }}>studio precision.</span></div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid rgba(255,255,255,.24)", paddingTop: "20px", fontSize: "16px", color: "#c8ccc4" }}><span>Voice cloning · Text to speech · 24 kHz audio</span><span style={{ background: "#ff5b35", color: "white", padding: "10px 18px", borderRadius: "24px", fontSize: "12px" }}>TRY VOICE LAB</span></div>
    </div>,
    { ...size },
  );
}
