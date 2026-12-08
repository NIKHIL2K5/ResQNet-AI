# 13 — Cloud Deployment Guide (Vercel + Render + Neon + Cloudinary)

ResQNet AI runs entirely on cloud infrastructure with zero local database or image storage dependencies:

1. **Neon PostgreSQL (`pgvector`)**:
   - Create a project on Neon; copy the pooled `DATABASE_URL` and unpooled `DIRECT_URL` (both with `?sslmode=require`).
   - Run `cd backend && npx prisma migrate deploy && npx prisma db seed` (enables `CREATE EXTENSION IF NOT EXISTS vector`, 768-dim `KnowledgeChunk` HNSW cosine index, and `tsvector` GIN full-text search index).
2. **Cloudinary**:
   - Create a free Cloudinary account; set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
3. **Render (`render.yaml`)**:
   - Deploy `resqnet-ai-service` (Docker from `ai-service/Dockerfile`) and `resqnet-backend` (Docker from `backend/Dockerfile`).
   - Set shared `INTERNAL_SERVICE_SECRET` and `AI_SERVICE_URL` pointing to the Render AI service URL.
   - Configure RAG embedding environment variables on `resqnet-ai-service`: `EMBEDDING_PROVIDER_PRIORITY=gemini,cloudflare`, `GEMINI_EMBEDDING_MODEL=gemini-embedding-001`, `CLOUDFLARE_EMBEDDING_MODEL=@cf/baai/bge-base-en-v1.5`, `EMBEDDING_DIMENSIONS=768`, `RAG_TOP_K=6`, `RAG_MIN_SCORE=0.22`.
4. **Vercel (`frontend/vercel.json`)**:
   - Set Root Directory to `frontend`.
   - Configure `VITE_API_URL=https://<your-backend>.onrender.com/api/v1` and `VITE_SOCKET_URL=https://<your-backend>.onrender.com`.
   - Set `CORS_ORIGIN=https://<your-frontend>.vercel.app` on the Render backend.

> **Free-Tier Limitations**: Render free web services sleep after 15 minutes of inactivity (causing ~30–50s cold starts), and free LLM inference tiers (Gemini/Groq/Cloudflare/OpenRouter) enforce per-minute/daily rate limits.
