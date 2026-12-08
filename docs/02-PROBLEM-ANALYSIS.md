# 02 — Problem Analysis

During urban floods and supply disruptions, emergency coordinators face four compounding failure modes:
1. **Fragmented Situational Awareness**: Weather forecasts, ground reports, road closures, and warehouse inventories live in disconnected silos.
2. **Unsafe AI Reliance**: Naive LLM chatbots hallucinate stock counts, invent population figures, or recommend routes across flooded roads.
3. **Concurrent Overselling & Double Booking**: Simultaneous coordinators or automated scripts reserve the same relief stock or dispatch the same vehicle twice.
4. **Single-Provider Outages**: Relying on a single cloud LLM API causes system-wide stalls during rate limits (HTTP 429) or service outages (5xx).

ResQNet AI solves these by pairing **deterministic optimization & ACID Neon PostgreSQL transactions** with a **Multi-Provider AI Gateway** and **mandatory human approval gates**.
