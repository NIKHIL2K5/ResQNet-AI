import re
from typing import Any, Dict, List


def tokenize(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]{2,}", text.lower()))


def rerank_candidates(
    query: str,
    candidates: List[Dict[str, Any]],
    disaster_type: str | None = None,
    geographic_region: str | None = None,
    top_k: int = 6,
) -> List[Dict[str, Any]]:
    """
    Hybrid reranker combining:
    - Vector cosine similarity (if present)
    - PostgreSQL FTS normalized rank
    - Exact query lexical overlap
    - Disaster type & geographic region metadata boosts
    """
    q_tokens = tokenize(query)
    reranked: List[Dict[str, Any]] = []

    for c in candidates:
        vec_score = float(c.get("vectorScore") or 0.0)
        fts_score = min(1.0, float(c.get("ftsScore") or 0.0))

        chunk_tokens = tokenize(f"{c.get('documentName', '')} {c.get('sectionTitle', '')} {c.get('content', '')}")
        overlap = len(q_tokens & chunk_tokens) / max(1, len(q_tokens))

        meta_boost = 0.0
        if disaster_type and str(c.get("disasterType", "")).upper() in (disaster_type.upper(), "GENERAL"):
            meta_boost += 0.08 if str(c.get("disasterType", "")).upper() == disaster_type.upper() else 0.02
        if geographic_region and str(c.get("geographicRegion", "")).upper() in (geographic_region.upper(), "ALL"):
            meta_boost += 0.06 if str(c.get("geographicRegion", "")).upper() == geographic_region.upper() else 0.02

        combined = round(0.55 * vec_score + 0.20 * fts_score + 0.20 * overlap + meta_boost, 4)
        reranked.append({**c, "rerankScore": combined})

    reranked.sort(key=lambda item: item["rerankScore"], reverse=True)
    return reranked[:top_k]
