"use client";

import { Download, Pause, Play, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import WaveSurfer from "wavesurfer.js";
import { formatClockTime } from "../../lib/packs";
import { useStudio } from "./StudioContext";

const SPEEDS = [1, 1.25, 1.5, 0.85] as const;

export function PersistentAudioPlayer() {
  const { activeTrack, clearTrack, audioPrefs } = useStudio();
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
    if (!el || !activeTrack?.src) return;
    setReady(false);
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);

    const ws = WaveSurfer.create({
      container: el,
      height: 40,
      waveColor: "#3A3A3A",
      progressColor: "#FF4800",
      cursorColor: "#FF4800",
      cursorWidth: 1,
      barWidth: 2,
      barGap: 2,
      barRadius: 2,
      normalize: true,
      backend: "WebAudio",
    });

    wsRef.current = ws;

    ws.on("ready", () => {
      setDuration(ws.getDuration());
      setReady(true);
      ws.setPlaybackRate(audioPrefs.defaultSpeed || SPEEDS[speedIdx]);
      if (audioPrefs.autoplay) {
        void ws.play().catch(() => {});
      }
    });
    ws.on("audioprocess", (t) => setCurrentTime(t));
    ws.on("seeking", (t) => setCurrentTime(t));
    ws.on("play", () => setPlaying(true));
    ws.on("pause", () => setPlaying(false));
    ws.on("finish", () => setPlaying(false));

    void ws.load(activeTrack.src).catch(() => {});

    return () => {
      ws.destroy();
      wsRef.current = null;
    };
  }, [activeTrack?.src]);

  useEffect(() => {
    if (wsRef.current && ready) {
      wsRef.current.setPlaybackRate(SPEEDS[speedIdx]);
    }
  }, [speedIdx, ready]);

  if (!activeTrack) return null;

  const downloadHref =
    audioPrefs.defaultFormat === "wav"
      ? activeTrack.wavUrl || activeTrack.mp3Url || activeTrack.src
      : activeTrack.mp3Url || activeTrack.wavUrl || activeTrack.src;
  const downloadExt = activeTrack.wavUrl && downloadHref === activeTrack.wavUrl ? "wav" : "mp3";

  return (
    <div
      role="region"
      aria-label="Persistent audio player"
      className="sticky bottom-3 z-30 mx-4 mb-3 rounded-2xl border border-[#333333] bg-[#141414] px-4 py-3 text-[#FAF7F2] shadow-2xl sm:mx-7"
    >
      <div className="flex flex-wrap items-center gap-3.5">
        <button
          type="button"
          disabled={!ready}
          onClick={() => void wsRef.current?.playPause()}
          aria-label={playing ? "Pause audio" : "Play audio"}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FF4800] text-white transition-transform hover:scale-105 disabled:opacity-40"
        >
          {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
        </button>

        <div className="min-w-[130px] max-w-[200px]">
          <div className="truncate text-xs font-semibold text-white">{activeTrack.title}</div>
          <div className="truncate font-mono text-[10px] text-[#9C9790]">{activeTrack.subtitle}</div>
        </div>

        <div ref={containerRef} className="min-w-[160px] flex-1" />

        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-[#9C9790] tabular-nums">
            {formatClockTime(currentTime)} / {formatClockTime(duration)}
          </span>

          <button
            type="button"
            onClick={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
            className="rounded-lg border border-[#333333] bg-[#1C1C1C] px-2 py-1 font-mono text-[11px] text-[#FAF7F2] hover:border-[#FF4800]"
          >
            {SPEEDS[speedIdx]}x
          </button>

          <button
            type="button"
            onClick={() => {
              const ws = wsRef.current;
              if (!ws) return;
              const next = !muted;
              ws.setMuted(next);
              setMuted(next);
            }}
            aria-label={muted ? "Unmute" : "Mute"}
            className="rounded-lg p-1.5 text-[#9C9790] hover:text-white"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <a
            href={downloadHref}
            download={`voiceclone_studio_${activeTrack.id.slice(0, 8)}.${downloadExt}`}
            aria-label="Download audio"
            className="inline-flex items-center gap-1 rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1.5 font-mono text-[11px] text-[#FAF7F2] hover:border-[#FF4800]"
          >
            <Download className="h-3.5 w-3.5 text-[#FF4800]" />
            <span className="hidden sm:inline uppercase">{downloadExt}</span>
          </a>

          <button
            type="button"
            onClick={clearTrack}
            aria-label="Close player"
            className="rounded-lg p-1.5 text-[#9C9790] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
