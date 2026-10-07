# FE-04H — Add New Analysis Integration Tests

**Assignee:** Developer 2
**Priority:** Medium
**Estimate:** 2 points

## User Story

As the development team, we want automated tests covering the shared New Analysis dashboard so that either input implementation can change without breaking the overall workflow.

## Important Scope

Do **not** retest Monaco internals or Developer 1's dropzone internals here.

This ticket tests **page integration**.

## Snippet Scenario

```text
1. Open New Analysis.
2. Switch to Paste Code.
3. Confirm heading changes to "Analyze a code snippet."
4. Confirm CodeSnippetInput renders.
5. Paste valid code.
6. Verify "Snippet ready" appears.
7. Verify line count updates.
8. Enter project context.
9. Click Analyze Code.
10. Verify snippet payload contains:
    - code
    - language
    - filename
    - context
11. Return mocked analysis ID.
12. Verify navigation to Analysis.
```

## Mode Switching Scenario

```text
1. Enter Project Context.
2. Switch to Paste Code.
3. Enter snippet.
4. Switch to File Upload.
5. Verify Project Context remains.
6. Switch back to Paste Code.
7. Verify expected snippet-draft behavior.
```

## Submission Error Scenario

```text
1. Enter valid snippet.
2. Start analysis.
3. Mock API failure.
4. Verify snippet remains.
5. Verify project context remains.
6. Verify error is announced.
7. Retry.
8. Mock successful response.
9. Verify navigation.
```

## Acceptance Criteria

- [ ] Input-mode switching works.
- [ ] Mode-specific heading updates.
- [ ] Existing CodeSnippetInput integrates successfully.
- [ ] Project context persists across mode changes.
- [ ] Snippet readiness updates from code state.
- [ ] Valid snippet produces expected payload.
- [ ] API failure preserves user work.
- [ ] Retry succeeds.
- [ ] Tests use stable accessible selectors.
- [ ] Tests do not use arbitrary timeout sleeps.
