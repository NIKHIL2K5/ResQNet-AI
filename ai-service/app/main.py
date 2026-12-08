import base64
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from .config import settings
from .orchestrator.workflow_engine import WorkflowOrchestrator
from .providers.ai_gateway import AIGateway
from .rag.chunker import chunk_segments
from .rag.embedding_gateway import EmbeddingGateway
from .rag.extractor import extract_text_segments
from .rag.generator import RAGGenerationService
from .rag.reranker import rerank_candidates
from .schemas.contracts import WorkflowRunRequest, WorkflowRunResponse

gateway = AIGateway()
orchestrator = WorkflowOrchestrator(gateway)
embedding_gateway = EmbeddingGateway()
rag_generator = RAGGenerationService(gateway)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    startup_summary = gateway.validate_startup()
    print(f"[ResQNet AI Service] Startup provider validation: {startup_summary}")
    yield


app = FastAPI(
    title="ResQNet AI Multi-Agent, RAG & LLM Gateway Service",
    version="1.1.0",
    lifespan=lifespan,
)

def verify_internal_secret(x_internal_service_secret: str = Header(default="")) -> None:
    if not x_internal_service_secret or x_internal_service_secret != settings.INTERNAL_SERVICE_SECRET:
        raise HTTPException(status_code=401, detail="Unauthorized internal service request")


class ProcessDocumentRequest(BaseModel):
    fileName: str
    mimeType: str = ""
    contentBase64: str
    targetChars: int = 900
    overlapChars: int = 150


class EmbedQueryRequest(BaseModel):
    query: str = Field(min_length=1, max_length=2000)


class GenerateRAGRequest(BaseModel):
    query: str = Field(min_length=1, max_length=2000)
    module: str = "assistant"
    disasterType: Optional[str] = None
    geographicRegion: Optional[str] = None
    topK: int = 6
    candidates: List[Dict[str, Any]] = Field(default_factory=list)
    operationalContext: Dict[str, Any] = Field(default_factory=dict)
    conversationHistory: List[Dict[str, str]] = Field(default_factory=list, max_length=10)
    preferredProvider: Optional[str] = None


@app.get("/health")
async def health():
    return {"status": "ok", "service": "resqnet-ai-service"}


@app.get("/ready")
async def ready():
    return {"status": "ready", "service": "resqnet-ai-service"}


@app.get("/internal/v1/providers/health", dependencies=[Depends(verify_internal_secret)])
async def providers_health():
    return {
        **gateway.get_sanitized_health(),
        "embeddings": embedding_gateway.get_health(),
    }


@app.post(
    "/internal/v1/workflows/execute",
    response_model=WorkflowRunResponse,
    dependencies=[Depends(verify_internal_secret)],
)
async def execute_workflow(req: WorkflowRunRequest):
    return await orchestrator.execute_workflow(req)


@app.get("/internal/v1/rag/health", dependencies=[Depends(verify_internal_secret)])
async def rag_health():
    return {
        "embeddings": embedding_gateway.get_health(),
        "llmGateway": gateway.get_sanitized_health(),
    }


@app.post("/internal/v1/rag/process-document", dependencies=[Depends(verify_internal_secret)])
async def process_document(req: ProcessDocumentRequest):
    try:
        raw_bytes = base64.b64decode(req.contentBase64)
        segments = extract_text_segments(raw_bytes, req.fileName, req.mimeType)
        chunks = chunk_segments(segments, target_chars=req.targetChars, overlap_chars=req.overlapChars)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    embed_res = await embedding_gateway.embed([c.content for c in chunks])
    if not embed_res.success:
        return {
            "success": False,
            "errorCode": embed_res.error_code or "EMBEDDING_UNAVAILABLE",
            "errorMessage": embed_res.error_message,
            "chunkCount": len(chunks),
            "chunks": [],
        }

    return {
        "success": True,
        "provider": embed_res.provider,
        "model": embed_res.model,
        "dimensions": embed_res.dimensions,
        "fallbackUsed": embed_res.fallback_used,
        "latencyMs": embed_res.latency_ms,
        "chunks": [
            {
                "chunkIndex": c.chunk_index,
                "pageNumber": c.page_number,
                "sectionTitle": c.section_title,
                "content": c.content,
                "tokenEstimate": c.token_estimate,
                "embedding": embed_res.embeddings[idx],
            }
            for idx, c in enumerate(chunks)
        ],
    }


@app.post("/internal/v1/rag/embed-query", dependencies=[Depends(verify_internal_secret)])
async def embed_query(req: EmbedQueryRequest):
    res = await embedding_gateway.embed([req.query])
    if not res.success or not res.embeddings:
        return {
            "success": False,
            "errorCode": res.error_code or "EMBEDDING_UNAVAILABLE",
            "errorMessage": res.error_message,
        }
    return {
        "success": True,
        "provider": res.provider,
        "model": res.model,
        "dimensions": res.dimensions,
        "fallbackUsed": res.fallback_used,
        "latencyMs": res.latency_ms,
        "embedding": res.embeddings[0],
    }


@app.post("/internal/v1/rag/generate", dependencies=[Depends(verify_internal_secret)])
async def generate_rag(req: GenerateRAGRequest):
    reranked = rerank_candidates(
        query=req.query,
        candidates=req.candidates,
        disaster_type=req.disasterType,
        geographic_region=req.geographicRegion,
        top_k=req.topK,
    )
    result = await rag_generator.generate_answer(
        query=req.query,
        module=req.module,
        chunks=reranked,
        operational_context=req.operationalContext,
        conversation_history=req.conversationHistory,
        preferred_provider=req.preferredProvider,
    )
    return {
        **result,
        "rerankedChunks": reranked,
    }
