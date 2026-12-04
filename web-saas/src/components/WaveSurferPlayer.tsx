"use client";

import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import WaveSurfer from "wavesurfer.js";
import { formatClockTime } from "../lib/packs";

interface WaveSurferPlayerProps {
  src: string;
  title?: string;
  theme?: "dark" | "light";
  height?: number;
  playbackRate?: number;
}

const SPEEDS = [1, 1.25, 1.5, 0.85] as const;

export function WaveSurferPlayer({
  src,
  title = "Audio waveform",
  theme = "dark",
  height = 56,
  playbackRate,
}: WaveSurferPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !src) return;
    setReady(false);
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);

    const ws = WaveSurfer.create({
      container: el,
      height,
      waveColor: theme === "dark" ? "#3A3A3A" : "#C5C0B8",
      progressColor: "#FF4800",
      cursorColor: "#FF4800",
      cursorWidth: 1,
      barWidth: 2,
      barGap: 2,
      barRadius: 0,
      normalize: true,
      backend: "WebAudio",
    });

    wsRef.current = ws;

    ws.on("ready", () => {
      setDuration(ws.getDuration());
      setReady(true);
      if (playbackRate) ws.setPlaybackRate(playbackRate);
    });
    ws.on("audioprocess", (time) => setCurrentTime(time));
    ws.on("seeking", (time) => setCurrentTime(time));
    ws.on("play", () => setPlaying(true));
    ws.on("pause", () => setPlaying(false));
    ws.on("finish", () => setPlaying(false));

    void ws.load(src).catch(() => {
      // ignore abort errors on quick unmount/src swap
    });

    return () => {
      ws.destroy();
      wsRef.current = null;
    };
  }, [src, height, theme]);

  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || !ready) return;
    const rate = playbackRate ?? SPEEDS[speedIdx];
    ws.setPlaybackRate(rate);
  }, [playbackRate, speedIdx, ready]);

  const isDark = theme === "dark";

  return (
    <div
      className={`rounded-xl border px-3.5 py-3 ${
        isDark
          ? "border-[#2C2C2C] bg-[#141414] text-[#FAF8F5]"
          : "border-[#E5E1DB] bg-[#FFFFFF] text-[#111111]"
      }`}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={!ready}
          onClick={() => void wsRef.current?.playPause()}
          aria-label={playing ? `Pause ${title}` : `Play ${title}`}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FF4800] text-white transition-colors hover:bg-[#E63F00] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4800]"
        >
          {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
        </button>

        <div ref={containerRef} className="min-w-0 flex-1" aria-label={title} />

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`font-mono text-[11px] tabular-nums ${
              isDark ? "text-[#A09D96]" : "text-[#646464]"
            }`}
          >
            {formatClockTime(currentTime)} / {formatClockTime(duration)}
          </span>

          {playbackRate === undefined && (
            <button
              type="button"
              onClick={() => setSpeedIdx((p) => (p + 1) % SPEEDS.length)}
              aria-label="Toggle playback speed"
              className={`border px-2 py-1 font-mono text-[11px] transition-colors ${
                isDark
                  ? "border-[#2F2F2F] text-[#E8E4DD] hover:border-[#FF4800]"
                  : "border-[#C5C0B8] text-[#101010] hover:border-[#101010]"
              }`}
            >
              {SPEEDS[speedIdx]}x
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const ws = wsRef.current;
              if (!ws) return;
              const next = !muted;
              ws.setMuted(next);
              setMuted(next);
            }}
            aria-label={muted ? "Unmute audio" : "Mute audio"}
            className={`p-1.5 transition-colors ${
              isDark ? "text-[#A09D96] hover:text-white" : "text-[#646464] hover:text-[#101010]"
            }`}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
