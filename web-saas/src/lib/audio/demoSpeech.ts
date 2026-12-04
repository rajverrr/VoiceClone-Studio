/**
 * Generates an interactive Web Audio API preview WAV Blob for Demo Mode
 * when no live GPU worker is connected. Clearly marked as a demo acoustic preview
 * (never presented as real neural voice cloning).
 */
export function buildDemoPreviewWavUrl(text: string, voicePitchHz = 138): string {
  const sr = 24000;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const durationSec = Math.min(8, Math.max(2.6, words * 0.28));
  const totalSamples = Math.floor(sr * durationSec);
  const samples = new Float32Array(totalSamples);

  // Create rhythmic syllable-like cadence envelopes from the text
  const syllables = Math.max(4, Math.min(28, Math.round(durationSec * 3.4)));
  const segLen = Math.floor(totalSamples / syllables);

  for (let s = 0; s < syllables; s++) {
    const start = s * segLen;
    const end = Math.min(totalSamples, start + segLen);
    const charCode = text.charCodeAt(s % Math.max(1, text.length)) || 65;
    const pitchMod = 1 + ((charCode % 11) - 5) * 0.024;
    const f0 = voicePitchHz * pitchMod;
    const isPause = s > 0 && s % 6 === 0;

    for (let i = start; i < end; i++) {
      if (isPause) {
        samples[i] = 0;
        continue;
      }
      const localPos = (i - start) / Math.max(1, end - start);
      const env = Math.sin(Math.PI * localPos) ** 0.7;
      const t = i / sr;
      // Warm vocal-formant harmonic stack (f0 + 2*f0 + 3*f0 + subtle breath)
      const fund = Math.sin(2 * Math.PI * f0 * t) * 0.42;
      const h2 = Math.sin(2 * Math.PI * f0 * 2 * t) * 0.26;
      const h3 = Math.sin(2 * Math.PI * f0 * 3 * t) * 0.14;
      const h4 = Math.sin(2 * Math.PI * f0 * 4.5 * t) * 0.06;
      samples[i] = (fund + h2 + h3 + h4) * env * 0.55;
    }
  }

  // Encode 16-bit PCM mono WAV
  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, totalSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  const blob = new Blob([buffer], { type: "audio/wav" });
  return URL.createObjectURL(blob);
}
