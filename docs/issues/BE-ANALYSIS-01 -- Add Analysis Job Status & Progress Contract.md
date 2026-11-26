## BE-ANALYSIS-01 — Add Analysis Job Status & Progress Contract [#85](https://github.com/DeethyaMak/Verify/issues/85)

**Priority:** High

### Goal

Expose enough persisted backend state to drive the Analysis page through real asynchronous job polling, while keeping the existing history result endpoint as the source of the completed analysis.

### Confirmed response shape

```ts
type AnalysisStatus = {
  analysisId: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled";
  progressPercent: number;
  stages: AnalysisStage[];
  metrics?: {
    filesIndexed?: number;
    totalFiles?: number;
    linesInspected?: number;
    dataFlowPaths?: number;
    rulesEvaluated?: number;
  };
  queuedAt: string;
  startedAt?: string;
  updatedAt: string;
  completedAt?: string;
  estimatedRemainingSeconds?: number;
  error?: {
    code: string;
    message: string;
  };
};

type AnalysisStage = {
  id:
    | "parsing_indexing"
    | "static_analysis"
    | "security_review"
    | "complexity_maintainability"
    | "standards_best_practices"
    | "preparing_findings";
  status: "pending" | "queued" | "running" | "completed" | "failed" | "cancelled";
  progressPercent?: number;
  durationSeconds?: number;
};
```

### Job creation contract

Existing review entry points create jobs rather than returning final review results synchronously:

- `POST /review`
- `POST /review/file`
- `POST /review/project`

Successful acceptance returns `202 Accepted`:

```json
{"analysisId":"..."}
```

The frontend polls:

```text
GET /analysis/{analysis_id}/status
```

Prefer keeping status consistent with existing history routing, for example `GET /analyses/{analysis_id}/status`, if `/analysis/{analysis_id}/status` would create an inconsistent resource convention. The stable, non-guessable analysis UUID is the job ID and terminal result ID.

A job record must be persisted before the 202 response is returned. Anonymous jobs are owned by the existing `X-Device-Id` identity and authenticated jobs are owned by `user_id`.

### Status endpoint behavior

- Return `404` for nonexistent or unauthorized IDs, without revealing ownership information.
- Include `Cache-Control: no-store`.
- May include `Retry-After: 1` or another small polling interval.
- A completed status means the final persisted result is available through `GET /analyses/{analysis_id}`.
- Terminal states are immutable: `completed`, `failed`, and `cancelled` cannot return to `queued` or `running`.

### Progress contract

- `progressPercent` is an integer from 0 through 100 and must never decrease.
- Use fixed stage weights in one backend location.
- Equal weighting is acceptable: six stages of 1/6 each.
- Completed stages contribute their full weight.
- A running stage contributes partial progress only when the backend has a real measurable percentage.
- A newly queued job is 0.
- A completed job is 100.
- Failed/cancelled jobs retain their last real progress and are not forced to 100.

All timestamps are ISO 8601 UTC. `queuedAt` is set at job creation, `startedAt` is set at execution start, `updatedAt` changes on every persisted status/progress change, and `completedAt` is set for terminal states.

Stage durations use numeric seconds. `estimatedRemainingSeconds` is optional and must only be returned when based on real backend information; it is omitted for terminal states.

### Stage contract

- `pending`: not yet eligible
- `queued`: ready and waiting
- `running`: active
- `completed`: successful terminal state
- `failed`: stage caused or encountered failure
- `cancelled`: cancelled before or during the stage

`progressPercent` and `durationSeconds` are optional at the stage level.

### Persistence and metrics

Persist enough job input for a separate worker:

- analysis ID
- user ID or anonymous-device identity
- review type: `snippet`, `file`, or `project`
- language where applicable
- project context
- document IDs
- accepted source-file metadata
- source content or stable references to durable source content
- queued/status metadata

Metric definitions:

- `totalFiles`: accepted source files included in the request
- `filesIndexed`: accepted files successfully parsed/indexed
- `linesInspected`: cumulative source lines actually processed
- `dataFlowPaths`: cumulative data-flow paths discovered/analyzed
- `rulesEvaluated`: cumulative rule evaluations completed

Omit metrics that cannot currently be measured accurately. Do not use zero to mean unknown.

### Existing database audit findings

The live schema design is split across existing tables. No versioned Supabase migration directory or committed schema file exists for the core tables.

Existing relevant tables:

- `analyses`: terminal review metadata, result summary, stats, graph, context, ownership, project/version references
- `file_reviews`: one terminal result row per file
- `issues`: file-level findings
- `project_issues`: project-level findings
- `projects`: project metadata and ownership
- `project_files`: live project file content and content hash
- `project_versions`: version snapshots and optional `analysis_id`
- `file_blobs`: content-addressed project-version blobs
- `user_documents`: authenticated reference documents
- `device_usage`: anonymous review counting

Confirmed relationships include:

- `analyses.project_id -> projects.id` (`ON DELETE SET NULL`)
- `analyses.user_id -> auth.users.id` (`ON DELETE CASCADE`)
- `analyses.version_id -> project_versions.id`
- `file_reviews.analysis_id -> analyses.id` (`ON DELETE CASCADE`)
- `issues.file_review_id -> file_reviews.id` (`ON DELETE CASCADE`)
- `project_files.project_id -> projects.id` (`ON DELETE CASCADE`)
- `project_versions.project_id/user_id/parent_id/analysis_id` have the confirmed foreign-key relationships
- `file_blobs` is keyed by `(user_id, sha)`

`analyses` is only inserted after synchronous review completion today. It has no job, stage, progress, queue, heartbeat, or lease fields. Therefore a new `analysis_jobs` table is needed for live/persisted job state.

A suitable migration should persist at minimum:

- `id` (matching the terminal `analyses.id`)
- authenticated owner or anonymous-device ownership
- review type and job payload
- status and stage JSON
- progress and metrics JSON
- timestamps and terminal error
- worker lease/heartbeat fields

RLS should follow the existing service-role backend pattern; the backend already uses `SUPABASE_SERVICE_ROLE_KEY` and separately filters by `user_id` or device identity. Direct browser access to job records is not required.

### Worker design

The repository has no Redis, Celery, scheduler, FastAPI lifespan worker, or existing queue abstraction.

Recommended implementation:

- Add a FastAPI lifespan task in `main.py`.
- Poll `analysis_jobs` for queued work.
- Atomically claim jobs with a conditional database update or Postgres `SELECT ... FOR UPDATE SKIP LOCKED` RPC.
- A claim changes exactly one queued row to `running`, sets `startedAt`, lease owner, and lease expiry.
- Execute the existing pipeline and persist stage/metric progress updates.
- Persist the final result first, then atomically mark the job completed.
- Use the existing Supabase/Postgres RPC pattern for multi-table atomic operations.

`pg_cron` is not enabled, so stale leased `running` jobs should be recovered opportunistically when a worker polls: jobs whose lease or heartbeat is expired should be marked failed or requeued according to retry safety. Do not rerun automatically unless the pipeline is safe to retry.

The worker can use `ThreadPoolExecutor(REVIEW_WORKERS)` for work internal to a project review, as pipeline.py does today, but should not use an in-memory lock as the cross-worker job claim mechanism.

### Pipeline-to-stage mapping

The current pipeline is not divided into six real phases. These canonical stages are therefore not independent model executions unless the pipeline is refactored:

- `parsing_indexing`: `_prepare`, `detect_language`, `parse`, `_safe_build_graph`, `build_graph`, and `_with_related_context`
- `static_analysis`: `_static_issues` and `checks_for(language)`
- `security_review`: currently part of the one `_review_one` LLM call; no independent execution boundary
- `complexity_maintainability`: currently part of the same `_review_one` LLM call
- `standards_best_practices`: currently part of the same LLM call, including project context/reference rules
- `preparing_findings`: `clean_issues`, `clean_project_issues`, `tag_issues`, `_drop_unknown_locations`, `_project_findings`, `_with_issue_counts`, and graph/project result assembly

For the first implementation, use these real boundaries and do not fabricate independent timings:

1. `_prepare` / graph creation
2. per-file static checks
3. existing combined per-file LLM review and project-level pass
4. result cleanup/tagging/project findings
5. result persistence

The security, complexity, and standards stage IDs may represent status/reporting progress for one real combined LLM-review boundary until separate pipeline phases are implemented in a follow-up.

### Real progress update points

- Job claimed: set `parsing_indexing` running.
- Parsing all accepted files complete: set `parsing_indexing` completed and static analysis running.
- Static checks complete for all files: set `static_analysis` completed and the combined review stages running.
- Per-file review completion: real partial progress can be derived from `completedFiles / totalFiles` inside the existing combined review boundary.
- Cleanup/project findings complete: set `preparing_findings` running/completed.
- Final result persisted: set `preparing_findings` completed and the job `completed` atomically.

`filesIndexed`, `totalFiles`, and `linesInspected` can be measured from existing parsing data. `dataFlowPaths` and `rulesEvaluated` have no existing counters and should be omitted unless new real counters are added.

### Result persistence

The existing persistence layer currently generates `analysis_id` in `save_project_analysis` and `save_single_review`, then inserts `analyses`, `file_reviews`, `issues`, and `project_issues` sequentially. It is best-effort and deletes the parent after partial failure.

Worker implementation must change this behavior for job completion:

1. Execute the analysis pipeline.
2. Build the existing row shapes through `app.db.rows`.
3. Persist the complete result and terminal job state in one Postgres/RPC transaction.
4. Return `completed` only after the transaction commits.
5. If persistence fails, set `failed` with `RESULT_PERSISTENCE_FAILED` and no raw exception details.

Do not use the existing save functions' `None`/best-effort behavior for a job that must expose terminal success/failure.

### Failure codes

Use a small stable public set:

- `VALIDATION_FAILED`: invalid language/context/request or existing `ValueError` validation
- `ANALYSIS_PROVIDER_ERROR`: provider/rate-limit/refusal/provider response failure
- `ANALYSIS_TIMEOUT`: LLM or analysis timeout
- `ANALYSIS_PARSE_ERROR`: invalid/irreparable model JSON or source parsing failure
- `DOCUMENT_PROCESSING_FAILED`: reference-document loading or processing failure
- `RESULT_PERSISTENCE_FAILED`: final result or transaction persistence failure
- `INTERNAL_ANALYSIS_ERROR`: catch-all internal pipeline failure

Public errors use only:

```json
{"code":"...","message":"safe user-facing message"}
```

Log raw exceptions, stack traces, provider payloads, and diagnostics server-side only.

### Restart recovery

- `queued` rows remain eligible after restart.
- Claimed `running` rows use a heartbeat/lease or stale `updatedAt` policy.
- Abandoned work may be marked failed or requeued; do not retry automatically without proving retry safety.
- No cancellation endpoint is included in this ticket.

### Acceptance Criteria

- Review routes return `202` plus a stable `analysisId`.
- A job record and anonymous ownership exist before `202` is returned.
- Authenticated and anonymous callers are authorized by owner identity, not possession of the ID alone.
- `GET` status exposes independently readable canonical stages and numeric progress.
- Overall progress is monotonic and remains within 0–100.
- Completed-stage durations are exposed in numeric seconds.
- Failed/cancelled states are explicit and failed jobs expose safe structured errors.
- Status transitions follow the approved queued/running/terminal-state rules.
- A worker can claim and execute a job atomically across multiple workers.
- Restarted abandoned jobs do not remain stuck indefinitely.
- Completed means the existing analysis/history result is already persisted and retrievable.
- API tests cover queued -> running -> completed.
- API tests cover failure, cancellation representation, 404 ownership privacy, and monotonic progress.

### Implementation steps still to complete

1. Add and apply a versioned Supabase migration for `analysis_jobs` and any atomic claim/complete/stale-recovery Postgres RPCs.
2. Add database job repository/queue functions following `app.db.store` and existing `.rpc()` patterns.
3. Change `/review`, `/review/file`, `/review/project` to validate, persist payload/ownership, and return `202 {analysisId}`.
4. Add status models and `GET /analysis/{analysis_id}/status` or the convention-confirmed `/analyses/{analysis_id}/status` endpoint.
5. Add worker lifecycle startup and database polling in `main.py`.
6. Refactor the pipeline boundaries only enough to add real stage and metric updates.
7. Convert terminal result persistence to the atomic RPC/transaction implementation.
8. Add restart lease recovery and stale-job failure handling.
9. Migrate frontend API helpers, polling, status display, and result retrieval.
10. Update backend and frontend tests for the breaking async response shape.

### Confirmed repository implementation points

- Existing device ownership mechanism: `frontend/src/lib/device-id.ts`, persisted in `localStorage` as `verify:device-id` and sent as `X-Device-Id`.
- Existing request/service shared database client: `backend/app/db/client.py`.
- Existing repository pattern: `backend/app/db/repository.py`, `history.py`, `store.py`, and `rows.py`.
- Existing atomic multi-table write precedent: `backend/app/db/versions.py` uses Postgres RPC functions.
- Existing frontend synchronous assumptions: `frontend/src/lib/api.ts`, `frontend/src/lib/analysis.ts`, `frontend/src/components/new-analysis/analysis-flow.tsx`, `frontend/src/components/projects/project-detail-page.tsx`, and `frontend/src/test/lib/analysis.test.ts`.

### Out of scope

- Cancellation endpoint implementation
- SSE/WebSocket streaming
- Sophisticated ETA prediction
- Redis/Celery migration
- Retry dashboards or admin tooling
