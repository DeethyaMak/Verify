export interface MockEditorProps {
    value?: string;
    defaultValue?: string;
    language?: string;
    onChange?: (value: string | undefined) => void;
    onMount?: (editor: unknown, monaco: unknown) => void;
    height?: string | number;
    options?: Record<string, unknown>;
    [key: string]: unknown;
}

/**
 * Lightweight stand-in for `@monaco-editor/react` used in Jest/JSDOM,
 * where the real Monaco Editor cannot render. Mirrors the subset of the
 * public API (`value`, `onChange`) that component tests rely on, using a
 * plain textarea so whitespace/newlines behave identically to the real editor.
 */
export default function Editor({
    value,
    defaultValue,
    onChange,
}: MockEditorProps) {
    return (
        <textarea
            data-testid="monaco-editor-mock"
            aria-label="code editor"
            value={value}
            defaultValue={defaultValue}
            onChange={(event) => onChange?.(event.target.value)}
        />
    );
}
