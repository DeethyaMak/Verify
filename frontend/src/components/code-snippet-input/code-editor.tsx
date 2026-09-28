import { exampleSnippets, defaultLanguage } from "@/fixtures/exampleSnippets";
import Editor from "@monaco-editor/react";

export interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  language?: string;
  maxHeight?: number | string;
}

export function CodeEditor({
  value,
  onChange,
  language = defaultLanguage,
  maxHeight = 400,
}: CodeEditorProps) {
  const placeholder = exampleSnippets[language] ?? exampleSnippets[defaultLanguage];
  const isEmpty = value.length === 0;

  return (
    <div
      data-testid="code-editor-container"
      className="relative rounded-md border border-input bg-background"
      style={{ maxHeight, overflow: "auto" }}
    >
      {isEmpty && (
        <div
          data-testid="editor-placeholder"
          className="pointer-events-none absolute inset-0 whitespace-pre-wrap p-3 font-mono text-sm text-muted-foreground"
        >
          {placeholder}
        </div>
      )}
      <Editor
        value={value}
        language={language}
        onChange={(newValue) => onChange(newValue ?? "")}
        options={{ minimap: { enabled: false } }}
      />
    </div>
  );
}
