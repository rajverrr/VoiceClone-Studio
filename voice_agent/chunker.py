"""Intelligent script chunking for long-form natural speech synthesis."""

from __future__ import annotations

import re
from dataclasses import dataclass

# Common abbreviations that should not trigger sentence splits
_ABBREV_RE = re.compile(
    r"\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e|a\.m|p\.m|U\.S|U\.K|No|Fig|Inc|Ltd)\.",
    re.IGNORECASE,
)


@dataclass
class ScriptChunk:
    """A single synthesis chunk and the pause duration that follows it."""

    text: str
    pause_after_sec: float


def _protect_abbreviations(text: str) -> str:
    return _ABBREV_RE.sub(lambda m: m.group(0).replace(".", "<DOT>"), text)


def _restore_abbreviations(text: str) -> str:
    return text.replace("<DOT>", ".")


def _split_long_sentence(sentence: str, max_chars: int) -> list[str]:
    """Split a long sentence on clause punctuation or word boundaries without dropping words."""
    if len(sentence) <= max_chars:
        return [sentence]

    # Try splitting on commas, semicolons, colons, em-dashes first
    parts = re.split(r"(?<=[,;:\u2014-])\s+", sentence)
    chunks: list[str] = []
    current = ""

    for part in parts:
        part = part.strip()
        if not part:
            continue
        candidate = f"{current} {part}".strip() if current else part
        if len(candidate) <= max_chars:
            current = candidate
        else:
            if current:
                chunks.append(current)
                current = ""
            if len(part) <= max_chars:
                current = part
            else:
                # Hard wrap on word boundaries
                words = part.split()
                buf = ""
                for word in words:
                    cand_w = f"{buf} {word}".strip() if buf else word
                    if len(cand_w) <= max_chars:
                        buf = cand_w
                    else:
                        if buf:
                            chunks.append(buf)
                        buf = word
                if buf:
                    current = buf

    if current:
        chunks.append(current)
    return chunks


def chunk_script(
    script: str,
    max_chars: int = 190,
    sentence_pause_sec: float = 0.22,
    clause_pause_sec: float = 0.10,
    paragraph_pause_sec: float = 0.48,
) -> list[ScriptChunk]:
    """Split a multi-paragraph script into speech-safe chunks with natural pause timings."""
    cleaned = script.replace("\r\n", "\n").strip()
    if not cleaned:
        return []

    paragraphs = [p.strip() for p in re.split(r"\n\s*\n+", cleaned) if p.strip()]
    result: list[ScriptChunk] = []

    for p_idx, para in enumerate(paragraphs):
        # Collapse single line breaks inside a paragraph into spaces
        para_line = re.sub(r"\s*\n\s*", " ", para)
        para_line = re.sub(r"\s{2,}", " ", para_line).strip()
        protected = _protect_abbreviations(para_line)

        # Split sentences while preserving terminal punctuation and never dropping unpunctuated tail
        raw_sentences = re.split(r"(?<=[.!?])\s+", protected)
        sentences = [_restore_abbreviations(s).strip() for s in raw_sentences if s.strip()]

        for s_idx, sent in enumerate(sentences):
            if sent[-1] not in ".!?,;:":
                sent = sent + "."
            sub_chunks = _split_long_sentence(sent, max_chars=max_chars)
            for c_idx, sub in enumerate(sub_chunks):
                is_last_chunk_in_sent = c_idx == len(sub_chunks) - 1
                is_last_sent_in_para = s_idx == len(sentences) - 1
                is_last_para = p_idx == len(paragraphs) - 1

                if is_last_para and is_last_sent_in_para and is_last_chunk_in_sent:
                    pause = 0.0
                elif is_last_sent_in_para and is_last_chunk_in_sent:
                    pause = paragraph_pause_sec
                elif is_last_chunk_in_sent:
                    pause = sentence_pause_sec
                else:
                    pause = clause_pause_sec

                result.append(ScriptChunk(text=sub, pause_after_sec=pause))

    return result
