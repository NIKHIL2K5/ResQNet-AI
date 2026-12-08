# 15 — Known Limitations & Safety Boundaries

1. **Decision-Support Demonstrator Only**: ResQNet AI is not certified for real-world 911/112 dispatch or life-safety command.
2. **Synthetic Scenario Data**: Seeded Hyderabad flood populations, stock levels, road hazards, and vehicle positions are synthetic (`isSimulated: true`) and must never be cited as actual disaster statistics.
3. **Rainfall != Verified Flooding**: Open-Meteo precipitation data reflects meteorological observations/forecasts, not confirmed ground inundation.
4. **Public Routing & Geocoding Limits**: Public OSRM and Nominatim endpoints enforce rate limits and do not know live local flood closures; ResQNet AI overlays internal `RoadSegment` hazard records, and treats `UNKNOWN`/expired segments cautiously.
5. **Free-Tier Quotas**: Free LLM provider tiers may return HTTP 429 or experience cold starts; deterministic fallback preserves core allocation and human approval capabilities during complete AI outages.
