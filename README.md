# Verify

An LLM-assisted code review tool that improves code quality by combining
AST-based static analysis with an LLM pipeline. React + TypeScript frontend,
FastAPI backend.

## How it works

1. The user submits a file or pasted snippet (Input → Analysis → Results).
2. The backend parses it with tree-sitter to get structure and metrics
   (functions, classes, complexity, nesting).
3. Those facts plus the source go to an LLM via OpenRouter, with language-specific
   guidance, and come back as structured findings (line, category, severity, suggestion).

Supported: Python, JavaScript, TypeScript, Java, C++, and SQL (`.py .js .jsx .mjs .cjs .ts .tsx .mts .cts .java .cpp .cc .cxx .c++ .hpp .hh .hxx .h .sql`). SQL files are also checked without the model for things like `UPDATE`/`DELETE` with no `WHERE`, `= NULL`, `NOT IN (subquery)` and string-built SQL, and are linked to each other by the tables and functions they create and use. The list lives in `backend/app/analysis/registry.py`; `GET /languages` returns it.
Up to **10 files per analysis (200 KB each, 1 MB total)**. Files are reviewed
independently for now; cross-file (project-wide) analysis is planned, along with security standards (OWASP- yet to be implimented, CWE, CERT).

## Structure

- `frontend/` — React + TypeScript app (Vite, Tailwind, shadcn/ui, Jest)
- `backend/` — FastAPI app (`app/analysis` parsers, `app/llm` prompts/client, `app/routes` API)

## Getting started

Requires Python 3.10+ and Node 20+.

### 1. Environment file (shared)

The team shares one `backend/.env` (it holds the OpenRouter API key). Do not copy the api key in plain text and share it anywhere public  **never paste the key anywhere public such as in AI.** If you are using AI and need help with the .env make sure the api key is edited as sk-*************** when you paste the file, such that the key is not visible.

### 2. Backend (port 8123) Always start the backend first before running the frontend 
#### you need to run the backend and frontend in separate terminals 
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8123
```

API docs at http://127.0.0.1:8123/docs. The frontend expects port 8123.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

### 4. Database 
We are using supabase to save data, there is no authentication set up yet so we can not enable RLS
Supabase client lives in backend/app/db defined as get_supabase()
initialize as client = get_supabase()

Open http://localhost:5173. The dev server proxies `/api` to the backend, so
start the backend first. Run tests with `npm test`.

## Notes

- **Export report:** the first supported format is **Markdown** (`GET /analyses/{id}/export?format=md`). Only the signed-in
  owner of a saved analysis can export it, so sign in before running one. An analysis that isn't fully saved returns 409
  (`analysis_not_ready`). One with unreadable stored data returns 500 (`report_incomplete`) rather than a partial report.
- The model in `.env` is a free OpenRouter model. It "thinks" for thousands of tokens before answering, which made a
  review take about a minute. Set `LLM_REASONING_EFFORT=none` in `.env` to turn that off (about 7x faster in our benchmark,
  with the same bugs found). A model answer that isn't valid JSON is retried once (`LLM_MAX_ATTEMPTS`, default 2).
- What the model returns is filtered in code: findings pointing past the end of a file are dropped, near-duplicates are
  merged, and each file keeps at most `MAX_ISSUES_PER_FILE` (6) findings, of which at most `MAX_INFO_PER_FILE` (2) are low-priority
  "info" suggestions. Errors and warnings are never cut for that. See `backend/.env.example`.
- Free models allow 20 requests/minute and 50/day (a 10-file project uses up to 11). Compare settings with
  `python backend/scripts/benchmark_llm.py --help` (every run is a real request).
- Quick API check without the UI:
  `curl -F "files=@a.py;filename=src/a.py" -F "files=@b.ts;filename=web/b.ts" http://127.0.0.1:8123/review/project`
  (one file: `/review/file`)
- Run the Backend and Frontend in separate terminals 
- If anything fails, check the backend terminals and you can see the FASTAPI info to see where there is an error
