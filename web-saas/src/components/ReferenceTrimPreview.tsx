"use client";

import { Scissors } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { formatClockTime } from "../lib/packs";

interface ReferenceTrimPreviewProps {
  file: File;
  startSec: string;
  endSec: string;
  onStartChange: (val: string) => void;
  onEndChange: (val: string) => void;
}

export function ReferenceTrimPreview({
  file,
  startSec,
  endSec,
  onStartChange,
  onEndChange,
}: ReferenceTrimPreviewProps) {
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const objectUrl = useMemo(() => URL.createObjectURL(file), [file]);
  const isVideo = file.type.startsWith("video/");

  useEffect(() => {
    return () => URL.revokeObjectURL(objectUrl);
  }, [objectUrl]);

  const parsedStart = startSec !== "" ? Number(startSec) : null;
  const parsedEnd = endSec !== "" ? Number(endSec) : null;
  const trimLen =
    parsedStart !== null || parsedEnd !== null
      ? Math.max(0, (parsedEnd ?? duration) - (parsedStart ?? 0))
      : null;

  return (
    <div className="rounded-xl border border-[var(--border-light)] bg-[var(--bg-primary)] p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2 font-mono text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[#101010]">
          <Scissors className="h-3.5 w-3.5 text-[#FF4800]" aria-hidden="true" />
          Clip Preview &amp; Trim
        </span>
        <span className="text-[#646464] tabular-nums">
          {trimLen !== null && trimLen > 0
            ? `TRIM: ${trimLen.toFixed(1)}S`
            : duration > 12
              ? `TOTAL ${formatClockTime(duration)} (AUTO 10S)`
              : duration > 0
                ? `TOTAL ${formatClockTime(duration)}`
                : "READY"}
        </span>
      </div>

      {isVideo ? (
        <video
          src={objectUrl}
          controls
          playsInline
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          className="max-h-44 w-full border border-[#C5C0B8] bg-[#0C0C0C]"
        />
      ) : (
        <audio
          src={objectUrl}
          controls
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          className="h-9 w-full"
        />
      )}

      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="trim-start-input" className="font-mono text-[10px] uppercase tracking-wider text-[#646464]">
              Start (sec)
            </label>
            <button
              type="button"
              onClick={() => onStartChange(currentTime.toFixed(1))}
              className="font-mono text-[10px] font-semibold text-[#FF4800] hover:underline"
            >
              Mark {currentTime.toFixed(1)}s
            </button>
          </div>
          <input
            id="trim-start-input"
            type="number"
            min="0"
            step="0.5"
            value={startSec}
            onChange={(e) => onStartChange(e.target.value)}
            placeholder="Auto best 10s"
            className="w-full border border-[#C5C0B8] bg-[#F0ECE5] px-2.5 py-1.5 font-mono text-xs text-[#101010] focus-visible:border-[#101010] focus-visible:outline-none"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="trim-end-input" className="font-mono text-[10px] uppercase tracking-wider text-[#646464]">
              End (sec)
            </label>
            <button
              type="button"
              onClick={() => onEndChange(currentTime.toFixed(1))}
              className="font-mono text-[10px] font-semibold text-[#FF4800] hover:underline"
            >
              Mark {currentTime.toFixed(1)}s
            </button>
          </div>
          <input
            id="trim-end-input"
            type="number"
            min="0"
            step="0.5"
            value={endSec}
            onChange={(e) => onEndChange(e.target.value)}
            placeholder="Auto"
            className="w-full border border-[#C5C0B8] bg-[#F0ECE5] px-2.5 py-1.5 font-mono text-xs text-[#101010] focus-visible:border-[#101010] focus-visible:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
