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

### 1. Environment file

Copy `backend/.env.example` to `backend/.env` and fill it in. Git ignores `backend/.env`, so ask a teammate for the
values through a private channel. **Never commit it or paste the key anywhere public, such as into AI tools.** If you
need AI help with the file, mask the key first (`sk-***************`).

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

## Analysis jobs (progress and cancelling)

The New Analysis page runs a review as a background job, so it can show real progress and cancel it. The `/review`
routes still work, and "Analyze project" on a saved project still runs within one request.

| Request | Does |
| --- | --- |
| `POST /analysis-jobs` | starts a job; same form fields as `POST /review/project`. Returns 202 and its status |
| `POST /analysis-jobs/snippet` | starts a job for pasted code; same body as `POST /review` |
| `GET /analysis-jobs/{id}` | status: `queued`, `running`, `completed`, `failed` or `cancelled` |
| `POST /analysis-jobs/{id}/cancel` | cancels a queued or running job; safe to repeat |
| `GET /analysis-jobs/{id}/result` | the results of a completed job, shaped like `POST /review/project` |

Guests must send `X-Device-Id`. Only whoever started a job can read or cancel it; anyone else gets 404. A signed-in
user's completed analysis is saved to History under the same id.

**Status** uses camelCase: `analysisId`, `status`, `progressPercent` (0-100), `stages`, `metrics` (`filesIndexed`,
`totalFiles`, `linesInspected`), `startedAt`, `finishedAt`, `estimatedRemainingSeconds` (a rough guess, left out once
overdue), `saved` and `error`. Fields that do not apply are left out. The stages are `parsing`, `relationships`,
`file_review`, `project_review` and `saving`; each has `id`, `name`, `status` (`pending`, `running`, `completed`,
`failed`, `cancelled` or `skipped`) and, once completed, `durationMs`. Screens should act on `status`, `id` and
`code`, never on the wording of a name or message.

| `code` | Meaning |
| --- | --- |
| `model_rate_limited`, `no_files_reviewed`, `internal_error` | in `error`, why a job `failed` |
| `device_id_required` (400), `guest_limit_reached` (403), `too_many_active_analyses` (429), `server_busy` (503) | a job was not started |
| `analysis_not_cancellable`, `analysis_finishing` (409) | too late to cancel: it finished, or is being saved |
| `analysis_not_ready`, `analysis_cancelled`, `analysis_failed` (409) | there are no results to read |

**Cancelling** takes effect at once and no further file is sent to the model. A request already sent cannot be
recalled (and may still be retried once if its answer is unreadable); its answer is thrown away, and it still uses
model quota. A cancelled or failed job saves nothing and has no results,
not even for the files that had finished. A guest's cancelled job counts as one of their free reviews only if the
model had already been asked; a failed one does not count.

**In the app:** the Analysis page checks the job every 1.5 seconds and rides out a few failed checks. Cancel
waits for the backend to confirm; if it is too late, the page stays and shows the results. If you leave the page while
a review runs, a signed-in user's keeps going and reaches History, and a guest's is cancelled. Closing or reloading
the browser tab cancels nothing. The new frontend needs a backend that has these routes, so deploy the backend first.

**Limits:** jobs are kept in the backend's memory, so **run one backend process**. A restart or redeploy loses
unfinished jobs and guests' results (saved analyses stay in History). Finished jobs are dropped after an hour. See
`backend/.env.example` for the `JOB_*` and `MAX_*` settings.

## Findings: categories and verification status

Every finding, whether it is about one file or several, has a `category` and a `verificationStatus`. Reviews, analysis
job results and saved analyses all return them.

**Categories** are `security`, `performance`, `logic`, `complexity`, `naming`, `style`, `best_practice`,
`dependencies`, `duplication`, `architecture`, `consistency` and `other`. These are ids; the screen decides how to
label them. The backend maps other spellings (`documentation`, `type_hints` and `error_handling` are
`best_practice`; `formatting` is `style`; `maintainability` is `complexity`), and anything it does not recognize is
`other`. The full mapping is `_CATEGORY_ALIASES` in `backend/app/llm/schemas.py`.

**Verification status** is decided by the backend (`backend/app/llm/verification.py`), never by the model and never
from severity:

| Status | Meaning |
| --- | --- |
| `verified` | a check that reads the code established it: the SQL file checks, the cross-file checks (circular imports, imports of files not uploaded, identical functions), or a model finding about complexity in a function whose measured cyclomatic complexity is over 10 |
| `review` | a model finding tied to the code but not proven: it names something written within 2 lines of the line it reports, or involves files linked by an import |
| `unverified` | a model finding with neither, and any finding saved before this existed |

So `review` means the finding points at real code, not that its reasoning was checked. Outside SQL and the cross-file
checks, few findings can be `verified`.

**Totals:** results carry `verificationCounts` and `issuesByCategory` (every category, including zeros), counted from
the findings in that response, with or without a `project` section. `project.stats.issues_by_category` lists only
categories that occur.

**In the app:** the Results page shows both totals, and each finding carries its status (History does too, without the
two total boxes). The frontend only displays what the backend sends.

**Database:** run `backend/sql/finding_verification.sql` once in the Supabase SQL editor, and read the result of its
last query. Until the columns exist, analyses still save, but their findings read back as `unverified`.

## Deployment settings

These are the settings a hosted copy needs. Before sharing one publicly, check that every Supabase table has row-level
security, and limit guest reviews on the server (the current guest limit can be bypassed).

| Where | Setting | Value |
| --- | --- | --- |
| Backend | start command | `uvicorn main:app --host 0.0.0.0 --port $PORT` (from `backend/`; health check `/health`) |
| Backend | `OPENROUTER_API_KEY`, `MODEL_NAME` | see `backend/.env.example` |
| Backend | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | the service role key stays on the server |
| Backend | `CORS_ORIGINS` | the frontend's exact address, no trailing slash |
| Frontend (set before building) | `VITE_API_BASE` | the backend's address |
| Frontend (set before building) | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | the public key only |

Build the frontend with `npm ci && npm run build` (from `frontend/`), publish `dist/`, and serve `index.html` for
unknown paths so that refreshing a page works.

## Testing

| What | Command |
| --- | --- |
| Backend tests (pytest) | `cd backend && ./venv/bin/python -m pytest` |
| Backend coverage | `cd backend && ./venv/bin/python -m pytest --cov --cov-report=term-missing --cov-report=html` |
| Frontend tests (Jest) | `cd frontend && npm test` |
| Frontend coverage | `cd frontend && npm run test:coverage` |
| Browser tests (Playwright) | `cd frontend && npm run test:e2e` |

HTML coverage reports are written to `backend/htmlcov/` and `frontend/coverage/`.

**Browser tests** start the real frontend and backend on their own ports (5273, 8223, 8224), so they can run while the
app is running. Supabase and OpenRouter are replaced by local stand-ins (`backend/e2e/server.py`), so they need no keys,
use no model quota and touch no real data. Any request to another host fails the test, except to the CDN that serves the
code editor, so they need an internet connection. They run in an installed copy of Google Chrome, and expect the backend
virtual environment at `backend/venv` with `requirements.txt` installed. After a failure, `npx playwright show-report`
shows screenshots and a trace.

They do **not** test the real Supabase database, its row-level security or SQL functions, or the quality of a real
model's findings.

## Measuring finding quality

`backend/evaluation/` holds files with known bugs, and `backend/scripts/evaluate_llm.py` measures precision and recall
on them. It calls the model only with `--run`. Read [its guide](backend/evaluation/README.md) before quoting a number.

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
