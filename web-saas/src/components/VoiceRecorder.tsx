"use client";

import { Check, Mic, RotateCcw, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatClockTime } from "../lib/packs";
import { WaveSurferPlayer } from "./WaveSurferPlayer";

interface VoiceRecorderProps {
  onClipReady: (file: File, previewUrl: string) => void;
}

export function VoiceRecorder({ onClipReady }: VoiceRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [recordedFile, setRecordedFile] = useState<File | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  function cleanupStream() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (timerRef.current) window.clearInterval(timerRef.current);
    rafRef.current = null;
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      void audioCtxRef.current.close();
    }
    audioCtxRef.current = null;
  }

  useEffect(() => {
    return () => {
      cleanupStream();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  async function startRecording() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Microphone recording is not supported in this browser. Upload an audio/video file instead.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || "audio/webm";
        const ext = finalMime.includes("mp4") ? "m4a" : "webm";
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const file = new File([blob], `mic_sample_${Date.now()}.${ext}`, { type: finalMime });
        const nextUrl = URL.createObjectURL(blob);
        setRecordedUrl(nextUrl);
        setRecordedFile(file);
        onClipReady(file, nextUrl);
        cleanupStream();
        setRecording(false);
      };

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const draw = () => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const c2d = canvas.getContext("2d");
          if (!c2d) return;
          analyser.getByteFrequencyData(data);

          const w = canvas.width;
          const h = canvas.height;
          c2d.clearRect(0, 0, w, h);

          const barCount = 32;
          const gap = 4;
          const barW = (w - gap * (barCount - 1)) / barCount;
          for (let i = 0; i < barCount; i++) {
            const val = data[i % data.length] / 255;
            const bh = Math.max(3, val * (h - 8));
            const x = i * (barW + gap);
            const y = (h - bh) / 2;
            c2d.fillStyle = val > 0.35 ? "#FF4800" : "#F0ECE5";
            c2d.fillRect(x, y, barW, bh);
          }
          rafRef.current = requestAnimationFrame(draw);
        };
        rafRef.current = requestAnimationFrame(draw);
      }

      setElapsedSec(0);
      setRecordedFile(null);
      recorder.start(250);
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      cleanupStream();
      setRecording(false);
      setError(
        err instanceof Error
          ? `Microphone permission error: ${err.message}`
          : "Could not access microphone.",
      );
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  }

  const sweetSpotReached = elapsedSec >= 8 && elapsedSec <= 25;

  return (
    <div className="rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">Microphone Studio Capture</div>
          <div className="text-xs text-[var(--text-secondary)]">
            Speak naturally for <span className="font-mono text-[#FF4800]">8–15s</span> in a quiet room.
          </div>
        </div>
        <div
          className={`rounded-lg border px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums ${
            recording
              ? sweetSpotReached
                ? "border-[#141414] bg-[#141414] text-white"
                : "border-[#FF4800] bg-[#FF4800] text-white"
              : "border-[var(--border-light)] bg-[var(--bg-primary)] text-[var(--text-primary)]"
          }`}
        >
          {recording ? "REC " : ""}
          {formatClockTime(elapsedSec)}
        </div>
      </div>

      <div className="mt-3 flex h-16 items-center justify-center overflow-hidden rounded-xl border border-[#2C2C2C] bg-[#141414] px-3">
        {recording ? (
          <canvas ref={canvasRef} width={440} height={54} className="h-12 w-full" />
        ) : (
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#646464]">
            {recordedFile ? "RECORDED SAMPLE ATTACHED" : "LIVE SIGNAL METER APPEARS WHILE RECORDING"}
          </span>
        )}
      </div>

      {error && (
        <div role="alert" className="mt-3 border border-[#FF4800] bg-[#FF4800]/10 px-3 py-2 text-xs text-[#101010]">
          {error}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!recording ? (
          <button
            type="button"
            onClick={() => void startRecording()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#FF4800] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#E63F00]"
          >
            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            {recordedFile ? "Re-record Clip" : "Start Recording"}
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center gap-2 rounded-xl bg-[#141414] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2A2A2A]"
          >
            <Square className="h-3.5 w-3.5 fill-current text-[#FF4800]" aria-hidden="true" />
            Stop &amp; Attach
          </button>
        )}

        {recordedFile && !recording && (
          <span className="inline-flex items-center gap-1 font-mono text-xs text-[#101010]">
            <Check className="h-3.5 w-3.5 text-[#FF4800]" /> READY ({(recordedFile.size / 1024).toFixed(0)} KB)
          </span>
        )}

        {recordedFile && !recording && (
          <button
            type="button"
            onClick={() => {
              if (recordedUrl) URL.revokeObjectURL(recordedUrl);
              setRecordedUrl(null);
              setRecordedFile(null);
              setElapsedSec(0);
            }}
            className="ml-auto inline-flex items-center gap-1 border border-[#C5C0B8] px-2.5 py-1.5 font-mono text-[11px] uppercase text-[#646464] hover:border-[#101010] hover:text-[#101010]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" /> Reset
          </button>
        )}
      </div>

      {recordedUrl && !recording && (
        <div className="mt-3">
          <WaveSurferPlayer src={recordedUrl} title="Mic recording" theme="light" height={46} />
        </div>
      )}
    </div>
  );
}
