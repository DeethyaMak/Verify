---
name: pr-reviewer
description: Comprehensive PR review using specialized agents
version: 2.0.0
tools:
  - Bash
  - Read
  - Grep
arguments:
  - name: pr
    type: string
    required: true
    description: PR number or URL
  - name: post
    type: boolean
    default: false
    description: Post review to GitHub
  - name: focus
    type: string
    default: all
    options: [all, security, performance, quality]
    description: Focus area for review
---

# Pull Request Reviewer

Coordinate specialized review agents for comprehensive PR analysis.

## Architecture

This skill is the Coordinator in a four-agent system:

```
                        [Coordinator]
                             |
        +--------------------+--------------------+
        |                    |                    |
        v                    v                    v
   [Security]          [Performance]         [Quality]
   [Reviewer]           [Reviewer]          [Reviewer]
        |                    |                    |
        +--------------------+--------------------+
                             v
                      [Report Generator]
```

- **Security Reviewer** (`security-reviewer` skill): injection, auth/authz, data exposure, dependency risk.
- **Performance Reviewer** (`performance-reviewer` skill): algorithm complexity, query efficiency, memory, caching.
- **Quality Reviewer** (`quality-reviewer` skill): organization, error handling, test coverage, documentation, best practices.
- **Coordinator** (this skill): dispatches to the above, aggregates findings, prioritizes, and generates the final report.

## Input

Pull request reference in one of these formats:
- PR number: `123`
- PR URL: `https://github.com/owner/repo/pull/123`
- Current branch with an open PR

## Workflow

### Phase 1: Gather PR Data

Use the GitHub CLI to fetch PR information:

```bash
# Get PR details
gh pr view {pr_number} --json title,body,files,additions,deletions,author

# Get full diff
gh pr diff {pr_number}

# Get file list only
gh pr view {pr_number} --json files --jq '.files[].path'
```

Also check repository instruction files (`CLAUDE.md`, `README.md`, coding guidelines) so agent reviews align with project standards. Always reference the linked ticket/issue for clarifying context on intended behavior and scope.

**PR data collection details:**
- **Basic info:** title, description, author, branch names, file list with change types, size metrics — via `gh pr view`.
- **Full diff:** complete diff analysis via `gh pr diff`.
- **Large PRs** (more than 20 files or 1000 lines changed):
  1. Focus on the most impactful files.
  2. Summarize the rest.
  3. Note explicitly in the report that the review scope was limited.

### Phase 2: Validate Eligibility

Confirm the pull request is open, active, and not a draft or closed item before dispatching agents. Skip or flag ineligible PRs instead of spending compute on a deep review.

### Phase 3: Analyze Scope

Determine which agents are needed:

1. **Always include:** Quality Reviewer.
2. **Include if security-relevant files are touched:**
   - Paths like `auth/`, `security/`, `crypto/`
   - Files referencing passwords, tokens, or keys
   - API endpoint changes
3. **Include if performance-relevant:**
   - Database queries
   - Loop operations
   - API calls
   - Large data processing

If the `focus` argument is not `all`, restrict dispatch to the requested reviewer (`security`, `performance`, or `quality`); Quality still runs unless `focus` explicitly excludes it.

### Phase 4: Dispatch to Agents

Run applicable agents in parallel for efficiency. Each agent receives the same PR diff, file list, and ticket/issue context, and returns findings independently.

### Phase 5: Aggregate Results

Collect all agent findings and normalize them to a common shape: `{ severity, type, file, line, description, recommendation }`.

**Determine overall status:**
- `BLOCKED`: any critical security issue.
- `NEEDS_WORK`: any high-severity issue.
- `APPROVED_WITH_SUGGESTIONS`: medium/low issues only.
- `APPROVED`: no issues, or info-only findings.

**Prioritize findings** by:
1. Severity (critical > high > medium > low > info).
2. Type (security > quality > performance).
3. Location (group findings from the same file together).

**Deduplicate:** merge overlapping findings when multiple agents flag the same underlying issue, keeping the highest severity and combining the reasoning.

**Generate action items:**
1. Must fix (security critical/high).
2. Should fix (quality issues).
3. Consider (performance suggestions).
4. Optional (minor improvements).

### Phase 6: Generate Report

Create a unified markdown report with:
- Overall assessment (status + one-line summary).
- Section-by-section summary (Security / Performance / Quality).
- Prioritized action items.
- Specific line comments (file + line + issue + fix).

## GitHub Integration (when `post` is true)

- **Post review summary:** use `gh pr review` with the appropriate status (`--approve`, `--request-changes`, or `--comment`).
- **Post line comments:** use the GitHub API (e.g. `gh api`) to add inline review comments tied to specific lines.
- **Set review status** based on findings:
  - Approve for clean reviews.
  - Request changes for blocking (critical/high) issues.
  - Comment-only for suggestions.

## Output Format

Structured markdown report with:
- Overall assessment
- Section-by-section summary
- Prioritized action items
- Specific line comments

## Test Cases

| Case | Scenario | Expected |
|---|---|---|
| Simple PR | Small PR, few changes | Quick, focused review |
| Security-sensitive PR | Touches auth code | Detailed security section; Security Reviewer dispatched |
| Performance-relevant PR | Contains database queries | Detailed performance section; Performance Reviewer dispatched |
| Large PR | Many files changed | Summarized review, prioritized issues, scope-limit note |
| Multi-issue PR | Security + performance + quality issues present | All findings captured and properly prioritized |
