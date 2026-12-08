import csv
import io
from dataclasses import dataclass
from typing import List
from pypdf import PdfReader
from docx import Document


@dataclass
class ExtractedSegment:
    page_number: int
    section_title: str | None
    text: str


SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".txt", ".md", ".csv"}


def extract_text_segments(file_bytes: bytes, file_name: str, mime_type: str = "") -> List[ExtractedSegment]:
    lower_name = file_name.lower()
    segments: List[ExtractedSegment] = []

    if lower_name.endswith(".pdf") or mime_type == "application/pdf":
        reader = PdfReader(io.BytesIO(file_bytes))
        for page_idx, page in enumerate(reader.pages, start=1):
            text = (page.extract_text() or "").strip()
            if text:
                first_line = text.splitlines()[0].strip()[:90] if text.splitlines() else None
                segments.append(
                    ExtractedSegment(
                        page_number=page_idx,
                        section_title=first_line,
                        text=text,
                    )
                )
    elif lower_name.endswith(".docx") or "wordprocessingml" in mime_type:
        doc = Document(io.BytesIO(file_bytes))
        current_section = "Overview"
        buffer: List[str] = []
        page_counter = 1

        for para in doc.paragraphs:
            txt = para.text.strip()
            if not txt:
                continue
            style_name = (para.style.name or "").lower() if para.style else ""
            if "heading" in style_name:
                if buffer:
                    segments.append(
                        ExtractedSegment(
                            page_number=page_counter,
                            section_title=current_section,
                            text="\n".join(buffer),
                        )
                    )
                    buffer = []
                    page_counter += 1
                current_section = txt[:100]
            else:
                buffer.append(txt)

        for table in doc.tables:
            for row in table.rows:
                cells = [c.text.strip() for c in row.cells if c.text.strip()]
                if cells:
                    buffer.append(" | ".join(cells))

        if buffer:
            segments.append(
                ExtractedSegment(
                    page_number=page_counter,
                    section_title=current_section,
                    text="\n".join(buffer),
                )
            )
    elif lower_name.endswith(".csv") or mime_type == "text/csv":
        decoded = file_bytes.decode("utf-8", errors="replace")
        reader = csv.DictReader(io.StringIO(decoded))
        rows_text: List[str] = []
        for idx, row in enumerate(reader, start=1):
            row_str = "; ".join(f"{k}: {v}" for k, v in row.items() if k and v is not None)
            if row_str.strip():
                rows_text.append(f"Row {idx}: {row_str}")
        if rows_text:
            # Group CSV rows in blocks of 25 rows per virtual page
            for start in range(0, len(rows_text), 25):
                block = rows_text[start : start + 25]
                segments.append(
                    ExtractedSegment(
                        page_number=(start // 25) + 1,
                        section_title=f"CSV Records {start + 1}-{start + len(block)}",
                        text="\n".join(block),
                    )
                )
    elif lower_name.endswith((".txt", ".md")) or mime_type.startswith("text/"):
        decoded = file_bytes.decode("utf-8", errors="replace").strip()
        if decoded:
            current_section = "Document Body"
            buffer: List[str] = []
            page_num = 1
            for line in decoded.splitlines():
                stripped = line.strip()
                if stripped.startswith("#"):
                    if buffer:
                        segments.append(
                            ExtractedSegment(
                                page_number=page_num,
                                section_title=current_section,
                                text="\n".join(buffer),
                            )
                        )
                        buffer = []
                        page_num += 1
                    current_section = stripped.lstrip("#").strip()[:100] or current_section
                else:
                    buffer.append(line)
            if buffer:
                segments.append(
                    ExtractedSegment(
                        page_number=page_num,
                        section_title=current_section,
                        text="\n".join(buffer),
                    )
                )
    else:
        raise ValueError(f"Unsupported file format for '{file_name}'. Allowed: PDF, DOCX, TXT, MD, CSV.")

    if not segments:
        raise ValueError(f"No readable text content could be extracted from '{file_name}'.")

    return segments
