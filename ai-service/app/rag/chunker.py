from dataclasses import dataclass
from typing import List
from .extractor import ExtractedSegment


@dataclass
class SemanticChunk:
    chunk_index: int
    page_number: int
    section_title: str | None
    content: str
    token_estimate: int


def chunk_segments(
    segments: List[ExtractedSegment],
    target_chars: int = 900,
    overlap_chars: int = 150,
) -> List[SemanticChunk]:
    chunks: List[SemanticChunk] = []
    chunk_idx = 0

    for seg in segments:
        paragraphs = [p.strip() for p in seg.text.split("\n\n") if p.strip()]
        if not paragraphs:
            paragraphs = [seg.text.strip()]

        current = ""
        for para in paragraphs:
            # Split oversized single paragraph by sentences/lines
            if len(para) > target_chars:
                if current:
                    chunks.append(
                        SemanticChunk(
                            chunk_index=chunk_idx,
                            page_number=seg.page_number,
                            section_title=seg.section_title,
                            content=current.strip(),
                            token_estimate=max(1, len(current.split())),
                        )
                    )
                    chunk_idx += 1
                    current = ""

                start = 0
                while start < len(para):
                    end = min(len(para), start + target_chars)
                    piece = para[start:end].strip()
                    if piece:
                        chunks.append(
                            SemanticChunk(
                                chunk_index=chunk_idx,
                                page_number=seg.page_number,
                                section_title=seg.section_title,
                                content=piece,
                                token_estimate=max(1, len(piece.split())),
                            )
                        )
                        chunk_idx += 1
                    if end >= len(para):
                        break
                    start = max(0, end - overlap_chars)
                continue

            candidate = f"{current}\n\n{para}".strip() if current else para
            if len(candidate) <= target_chars:
                current = candidate
            else:
                chunks.append(
                    SemanticChunk(
                        chunk_index=chunk_idx,
                        page_number=seg.page_number,
                        section_title=seg.section_title,
                        content=current.strip(),
                        token_estimate=max(1, len(current.split())),
                    )
                )
                chunk_idx += 1
                overlap_tail = current[-overlap_chars:].strip() if overlap_chars > 0 else ""
                current = f"{overlap_tail}\n\n{para}".strip() if overlap_tail else para

        if current.strip():
            chunks.append(
                SemanticChunk(
                    chunk_index=chunk_idx,
                    page_number=seg.page_number,
                    section_title=seg.section_title,
                    content=current.strip(),
                    token_estimate=max(1, len(current.split())),
                )
            )
            chunk_idx += 1

    return chunks
