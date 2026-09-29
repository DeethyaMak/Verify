---
name: verify-code-snippet-ui
description: Build Verify's New Analysis / Code Snippet frontend using the approved dark developer-tool design.
---

# Verify Code Snippet UI Skill

Use this skill when implementing or reviewing Developer 2's **New Analysis / Code Snippet** experience.

## Mission

Build a calm, professional AI-assisted code-auditing interface that clearly communicates:

`Input → Analysis → Results`

The product should feel like an advanced developer tool—not an AI chatbot, terminal, gaming interface, cyberpunk dashboard, or generic SaaS product.

## Developer 2 Scope

Developer 2 owns:

- `CodeSnippetPage`
- `CodeEditorCard`
- `EditorToolbar`
- `EditorFileName`
- `LanguageSelector`
- `FormatCodeButton`
- `CodeEditor`
- `EditorStatusBar`
- Snippet validation
- Editor state
- Empty, invalid, loading, and error states
- Analysis submission integration

Developer 2 should consume rather than duplicate:

- `AppShell`
- `PageContainer`
- `PageHeader`
- `WorkflowStepper`
- `InputMethodTabs`
- `ProjectContextCard`
- `AnalysisReadySummary`
- `PrivacyNotice`
- Shared buttons, inputs, selectors, and form components

## Preferred Stack

Unless the repository establishes another stack, use:

- React
- TypeScript
- Tailwind CSS
- shadcn/ui
- Radix UI
- CodeMirror 6
- Lucide icons

Monaco is acceptable if the project already uses it. Do not install both Monaco and CodeMirror.

## Design Principles

1. Keep the page dark, quiet, spacious, and structured.
2. Reserve violet and blue for focus, active controls, and primary actions.
3. Use status colors sparingly.
4. Use thin borders instead of strong shadows.
5. Apply glow only to active or important elements.
6. Use a sans-serif font for UI and monospace for code.
7. Prefer medium-radius rectangular surfaces.
8. Maintain a clear typography hierarchy.

## Avoid

- Chat bubbles
- Assistant avatars
- Prompt-composer styling
- Fake terminal chrome
- Hacker or Matrix visuals
- Heavy neon effects
- Excessive animation
- Dense dashboards
- Recreating all of VS Code
- Excessive rounded pills

## Design Schema

Use semantic design tokens instead of repeating raw values.

```ts
export const verifyTheme = {
  color: {
    canvas: "#080B12",
    sidebar: "#0A0E17",
    surface: "#101622",
    surfaceRaised: "#121927",
    surfaceStrong: "#151C2B",

    border: "#253047",
    borderStrong: "#34425E",

    text: "#F3F5FA",
    textMuted: "#A8B2C5",
    textSubtle: "#707D93",

    accent: "#7568F5",
    accentSoft: "#A79DFF",
    accentCool: "#61A9FF",

    success: "#52C99A",
  },

  radius: {
    control: 8,
    panel: 12,
    card: 16,
    pill: 999,
  },

  space: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
    section: 40,
  },

  shadow: {
    control: "0 7px 22px rgba(0,0,0,.24)",
    panel: "0 12px 32px rgba(0,0,0,.28)",
  },
} as const;
```

## Typography

| Role | Family | Size | Weight |
|---|---|---:|---:|
| Page title | Inter | 30px | 400–500 |
| Description | Inter | 14px | 400 |
| Section title | Inter | 17px | 400–500 |
| Control label | Inter | 12px | 500–600 |
| Helper text | Inter | 10–11px | 400 |
| Code | JetBrains Mono | 11–13px | 400 |
| Editor metadata | JetBrains Mono | 10px | 400 |

Use an `8 / 12 / 16 / 20 / 24 / 40` spacing rhythm.

## Page Structure

```text
AppShell
├── Sidebar
└── Workspace
    ├── WorkspaceHeader
    └── PageContainer
        ├── FlowContext
        │   ├── AI-assisted code audit
        │   └── WorkflowStepper
        ├── PageHeader
        │   ├── Analyze a code snippet
        │   ├── Supporting description
        │   └── PrivacyBadge
        └── InputWorkspace
            ├── MainColumn
            │   ├── InputMethodTabs
            │   └── CodeEditorCard
            └── SetupColumn
                ├── ProjectContextCard
                ├── AnalysisReadySummary
                └── PrivacyNotice
```

## Layout Guidance

- Sidebar: approximately `208px`
- Workspace header: approximately `68px`
- Editor column: approximately `738px`
- Setup column: approximately `352px`
- Major region gap: `24–40px`
- Use a maximum content width
- Stack the setup column below the editor on narrower screens
- Preserve the editor-first reading order

## Component Requirements

### `CodeSnippetPage`

Responsibilities:

- Own snippet and submission state
- Compose shared shell components
- Set the input method to `snippet`
- Disable submission when code is empty
- Submit normalized code and project context
- Navigate only after the API returns an analysis ID
- Preserve the draft when an error occurs

Do not store every keystroke globally unless draft persistence is explicitly required.

### `CodeEditorCard`

```ts
type CodeEditorCardProps = {
  fileName: string;
  language: SupportedLanguage;
  value: string;
  cursor: CursorPosition;
  isFormatting?: boolean;
  error?: string;

  onChange(value: string): void;
  onLanguageChange(language: SupportedLanguage): void;
  onFormat(): void;
};
```

Visual requirements:

- `12px` radius
- Dark raised surface
- One-pixel border
- Separate toolbar, editor, and status bar
- Subtle violet focus border
- Restrained focus glow
- No heavy shadow

### `EditorToolbar`

Left side:

- File-code icon
- Filename such as `auth.controller.ts`

Right side:

- Language selector
- Format-code action

Recommended toolbar height: approximately `46px`.

### `LanguageSelector`

```ts
export type SupportedLanguage =
  | "typescript"
  | "javascript"
  | "python"
  | "java";

export const LANGUAGE_OPTIONS = [
  {
    value: "typescript",
    label: "TypeScript",
    extension: "ts",
  },
  {
    value: "javascript",
    label: "JavaScript",
    extension: "js",
  },
  {
    value: "python",
    label: "Python",
    extension: "py",
  },
  {
    value: "java",
    label: "Java",
    extension: "java",
  },
] satisfies ReadonlyArray<{
  value: SupportedLanguage;
  label: string;
  extension: string;
}>;
```

Changing the language must:

- Update syntax highlighting
- Preserve code
- Preserve editor focus when possible
- Avoid overwriting a user-edited filename

### `CodeEditor`

```ts
export type CursorPosition = {
  line: number;
  column: number;
};

export type CodeEditorProps = {
  value: string;
  language: SupportedLanguage;
  ariaLabel?: string;

  onChange(value: string): void;
  onCursorChange(position: CursorPosition): void;
};
```

Required behavior:

- Line numbers
- Monospace font
- Syntax highlighting
- Keyboard-accessible editing
- Undo and redo
- Tab indentation
- Paste support
- Cursor-position callback
- Visible focus state
- Horizontal code scrolling

Do not add:

- Minimap
- File tree
- Terminal
- Debugger
- IDE activity rail

The gutter should use a slightly darker surface. Line numbers and active-line styling should remain subtle.

### `EditorStatusBar`

Display:

- `Ln {line}, Col {column}`
- `Spaces: 2`
- `UTF-8`
- `{lineCount} lines`

Use small monospace metadata.

### `FormatCodeButton`

Requirements:

- Compact icon action
- Tooltip: `Format code`
- Disabled when code is empty
- Disabled while formatting
- Never erase code when formatting fails
- Do not format automatically on every keystroke
- Preserve cursor position when possible

## Data Contracts

```ts
export type ProjectContext = {
  projectName?: string;
  primaryGoal?: string;
  framework?: string;
};

export type CodeSnippetDraft = {
  source: "snippet";
  fileName: string;
  language: SupportedLanguage;
  code: string;
  context: ProjectContext;
};

export type SubmitState =
  | { status: "idle" }
  | { status: "submitting" }
  | { status: "error"; message: string };

export type CreateAnalysisResponse = {
  analysisId: string;
  status: "queued" | "processing";
};
```

## Example Request

```json
{
  "source": "snippet",
  "fileName": "auth.controller.ts",
  "language": "typescript",
  "code": "export async function signIn() { ... }",
  "context": {
    "projectName": "Authentication Service",
    "primaryGoal": "Security and release readiness",
    "framework": "Node.js / Express"
  }
}
```

## Validation

Rules:

- Trim whitespace when determining whether the editor is empty
- Do not change submitted code except for line-ending normalization
- Project context is optional
- Show errors near the editor or submission section
- Disable `Analyze Code` when code is empty
- Preserve the draft after any error
- Display size limits before submission when applicable

```ts
export function validateSnippet(code: string): string | null {
  if (!code.trim()) {
    return "Paste code before starting an analysis.";
  }

  return null;
}
```

## Interaction States

### Empty

- Show placeholder: `Paste a function or module to analyze…`
- Analyze button is disabled
- Ready summary explains that code is required

### Ready

- Summary title: `Snippet ready`
- Show line count and estimated duration
- Analyze button becomes the strongest action

### Submitting

- Keep the editor visible
- Disable duplicate submissions
- Change button label to `Starting analysis…`
- Navigate only after receiving an analysis ID

### Error

- Preserve code and project context
- Show a concise inline message
- Allow retry
- Do not automatically reset the page

### Formatting

- Disable only the formatting action where possible
- Preserve focus and cursor position
- Announce formatting errors accessibly

## Example Page

```tsx
export function CodeSnippetPage() {
  const [language, setLanguage] =
    useState<SupportedLanguage>("typescript");

  const [code, setCode] = useState("");

  const [cursor, setCursor] = useState<CursorPosition>({
    line: 1,
    column: 1,
  });

  const [context, setContext] =
    useState<ProjectContext>({});

  const [submitState, setSubmitState] =
    useState<SubmitState>({ status: "idle" });

  const error = validateSnippet(code);
  const lineCount = code
    ? code.split(/\r?\n/).length
    : 0;

  async function submit() {
    if (
      error ||
      submitState.status === "submitting"
    ) {
      return;
    }

    setSubmitState({ status: "submitting" });

    try {
      const result = await createAnalysis({
        source: "snippet",
        fileName: `snippet.${extensionFor(language)}`,
        language,
        code: code.replace(/\r\n/g, "\n"),
        context,
      });

      navigate(`/analyses/${result.analysisId}`);
    } catch {
      setSubmitState({
        status: "error",
        message:
          "The analysis could not be started. Your snippet is still here.",
      });
    }
  }

  return (
    <AppShell>
      <PageContainer>
        <WorkflowStepper currentStep="input" />

        <PageHeader
          title="Analyze a code snippet"
          description="Paste a focused function or module for a fast, context-aware audit before you commit."
        />

        <div className="grid gap-6 xl:grid-cols-[minmax(0,738px)_352px]">
          <div className="space-y-3">
            <InputMethodTabs value="snippet" />

            <CodeEditorCard
              fileName={`snippet.${extensionFor(language)}`}
              language={language}
              value={code}
              cursor={cursor}
              onChange={setCode}
              onLanguageChange={setLanguage}
              onFormat={() =>
                formatSnippet({
                  code,
                  language,
                  onChange: setCode,
                })
              }
            />
          </div>

          <aside className="space-y-4">
            <ProjectContextCard
              value={context}
              onChange={setContext}
            />

            <AnalysisReadySummary
              ready={!error}
              title={
                error
                  ? "Add code to continue"
                  : "Snippet ready"
              }
              detail={`${lineCount} lines · estimated under 1 min`}
              actionLabel={
                submitState.status === "submitting"
                  ? "Starting analysis…"
                  : "Analyze Code →"
              }
              actionDisabled={
                Boolean(error) ||
                submitState.status === "submitting"
              }
              onAction={submit}
            />

            <PrivacyNotice />
          </aside>
        </div>
      </PageContainer>
    </AppShell>
  );
}
```

Adapt imports and API functions to the repository. Do not duplicate shared components merely to make the example compile.

## Accessibility

- All controls must be keyboard accessible
- Label the editor `Code snippet`
- Give icon buttons accessible names
- Provide visible focus rings
- Do not rely on color alone
- Announce errors through an `aria-live` region
- Preserve logical reading order when stacked
- Target WCAG AA contrast
- Respect `prefers-reduced-motion`

## Responsive Behavior

- Desktop: editor and setup appear side by side
- Medium: reduce page gutters before shrinking the editor
- Narrow: stack setup below the editor
- Mobile: follow the shared sidebar-collapse pattern
- Keep a useful minimum editor height
- Allow horizontal scrolling for long code lines

## Testing Requirements

Test that:

1. Empty code disables submission
2. Whitespace-only code is invalid
3. Language changes preserve code
4. Line count updates correctly
5. Cursor metadata updates
6. Formatting failures preserve code
7. Submission sends the correct payload
8. Duplicate submissions are prevented
9. API errors preserve code and context
10. Success navigates using the analysis ID
11. Editor controls are keyboard accessible
12. Responsive order remains correct

## Definition of Done

- Users immediately understand how to paste code
- The Input → Analysis → Results flow is visible
- The editor resembles a lightweight developer tool
- Empty, ready, submitting, formatting, and error states work
- Shared components are reused
- Semantic tokens are used instead of scattered colors
- Drafts survive unsuccessful operations
- Keyboard and screen-reader behavior is complete
- Type checking, linting, and tests pass

## Copilot Workflow

When asked to implement this feature:

1. Inspect the repository’s framework, theme, routing, API, and shared components.
2. Reuse existing components before adding dependencies.
3. State unavoidable assumptions briefly.
4. Implement the smallest complete vertical slice.
5. Include loading, error, empty, responsive, and accessibility states.
6. Run type checking, linting, and relevant tests.
7. Summarize changed files and dependencies on Developer 1.
