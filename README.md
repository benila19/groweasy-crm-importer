# GrowEasy CRM Importer

AI-powered CSV importer that maps leads from **any** CSV layout — Facebook Lead Ads, Google Ads, real-estate CRM exports, sales reports, or hand-built spreadsheets — into the GrowEasy CRM schema, without relying on fixed column names.

**Position applied for:** _Full-Time (replace with Intern if applicable)_

---

## How it works

1. **Upload** — user drops/picks a CSV. No processing yet.
2. **Preview** — the CSV is parsed client-side (PapaParse) and shown in a scrollable, sticky-header table exactly as uploaded.
3. **Confirm** — only on explicit confirmation does the frontend call the backend.
4. **AI Extraction** — the backend batches rows (default 20/batch) and sends each batch to Claude with a prompt that encodes the full GrowEasy CRM schema, the four allowed `crm_status` values, the five allowed `data_source` values, and the merge/skip rules from the assignment spec. The batch call streams progress back to the UI over Server-Sent Events.
5. **Results** — imported records and skipped rows (with reasons) are shown in two tables, plus import/skip counters.

## Architecture

```
groweasy-crm-importer/
├── backend/          Node.js + Express + TypeScript
│   ├── src/
│   │   ├── routes/extract.ts        POST /api/extract (SSE progress + result)
│   │   ├── services/csvParser.ts    CSV -> RawRow[], batching helper
│   │   ├── services/promptBuilder.ts System + user prompt (prompt engineering lives here)
│   │   ├── services/aiClient.ts     Provider-agnostic LLM call (Anthropic / OpenAI / Gemini)
│   │   ├── services/aiExtractor.ts  Batch orchestration, retries, schema validation
│   │   └── types/crm.ts             Shared CRM schema + enum constants
│   └── server.ts
└── frontend/         Next.js 14 (App Router) + TypeScript + Tailwind
    ├── app/page.tsx              4-step flow (upload → preview → processing → results)
    ├── components/FileUpload.tsx Drag & drop + file picker
    ├── components/DataTable.tsx  Responsive table, sticky header, horizontal+vertical scroll
    └── lib/api.ts                Fetches /api/extract and consumes the SSE stream
```

### Why this design

- **No fixed column assumption**: the backend never hardcodes source column names. Raw rows (with their original headers, whatever they are) are sent to the LLM, which does the semantic mapping. This is what makes Facebook exports, Google Ads exports, and a manually-typed spreadsheet all work through the same pipeline.
- **Batching**: rows are chunked (`BATCH_SIZE` env var) before hitting the LLM, both to stay within context/token limits and to keep the JSON the model has to produce per-call small and reliable.
- **Retries**: each batch gets `MAX_RETRIES` attempts with backoff before its rows are marked "skipped — AI extraction failed", so one bad batch never fails the whole import.
- **Server-side validation**: even though the prompt constrains `crm_status`/`data_source` to fixed enums, the backend re-validates every field against the allowed values and strips anything that doesn't match, so a model hallucination can never leak into the CRM data.
- **Provider-agnostic AI client**: `aiClient.ts` abstracts Anthropic/OpenAI/Gemini behind one `callAi()` function, switchable via `AI_PROVIDER` — the prompt and validation logic don't change per provider.

## Setup

### Prerequisites
- Node.js 20+
- An API key for at least one of: Anthropic, OpenAI, Gemini

### 1. Backend

```bash
cd backend
cp .env.example .env
# edit .env and add your ANTHROPIC_API_KEY (or switch AI_PROVIDER + the matching key)
npm install
npm run dev        # http://localhost:8080
```

### 2. Frontend

```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev         # http://localhost:3000
```

Open `http://localhost:3000`, upload a CSV, preview it, confirm, and watch the AI-mapped results come in.

### 3. Docker (optional)

```bash
# from the repo root, after filling backend/.env
docker compose up --build
```

## Deployment

- **Backend** → Render / Railway (set the env vars from `.env.example`, expose port 8080).
- **Frontend** → Vercel (set `NEXT_PUBLIC_API_BASE_URL` to the deployed backend URL).

## Environment variables

See `backend/.env.example` and `frontend/.env.local.example` for the full list. Key ones:

| Variable | Purpose |
|---|---|
| `AI_PROVIDER` | `anthropic` \| `openai` \| `gemini` |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | Used when `AI_PROVIDER=anthropic` |
| `BATCH_SIZE` | Rows sent to the LLM per call (default 20) |
| `MAX_RETRIES` | Retries per failed batch (default 2) |
| `NEXT_PUBLIC_API_BASE_URL` | Frontend → backend base URL |

## Notes / trade-offs

- Kept stateless (no database) — every import is a single request/response/stream cycle, per the assignment's "optional DB" note.
- Large CSVs: rows are processed in sequential batches with live progress; virtualizing the preview/results tables for very large files (10k+ rows) would be the next improvement.
- Test coverage: not included given the assessment timeframe — `services/aiExtractor.ts` and `services/csvParser.ts` are the highest-value units to cover next (pure functions, easy to mock the AI call).
