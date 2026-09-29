import { useEffect, useRef } from "react";

export interface CursorPositionEvent {
    position: { lineNumber: number; column: number };
}

type CursorListener = (event: CursorPositionEvent) => void;
type FocusListener = () => void;

export interface MockEditorProps {
    value?: string;
    defaultValue?: string;
    language?: string;
    onChange?: (value: string | undefined) => void;
    onMount?: (editor: unknown, monaco: unknown) => void;
    height?: string | number;
    options?: { readOnly?: boolean; [key: string]: unknown };
    [key: string]: unknown;
}

function computeCursorPosition(text: string, caretIndex: number) {
    const before = text.slice(0, caretIndex);
    const lines = before.split("\n");
    return { lineNumber: lines.length, column: lines[lines.length - 1].length + 1 };
}

/**
 * Lightweight stand-in for `@monaco-editor/react` used in Jest/JSDOM,
 * where the real Monaco Editor cannot render. Mirrors the subset of the
 * public API (`value`, `onChange`, `onMount`) that component tests rely on,
 * using a plain textarea so whitespace/newlines behave identically to the
 * real editor. `onMount` receives a fake editor instance exposing
 * `onDidChangeCursorPosition`, mirroring the real Monaco editor API, so
 * components can be written against the real Monaco contract.
 */
export default function Editor({
    value,
    defaultValue,
    language,
    onChange,
    onMount,
    options,
}: MockEditorProps) {
    const listenersRef = useRef<CursorListener[]>([]);
    const focusListenersRef = useRef<FocusListener[]>([]);
    const blurListenersRef = useRef<FocusListener[]>([]);

    useEffect(() => {
        const fakeEditor = {
            onDidChangeCursorPosition: (listener: CursorListener) => {
                listenersRef.current.push(listener);
                return { dispose: () => { } };
            },
            onDidFocusEditorWidget: (listener: FocusListener) => {
                focusListenersRef.current.push(listener);
                return { dispose: () => { } };
            },
            onDidBlurEditorWidget: (listener: FocusListener) => {
                blurListenersRef.current.push(listener);
                return { dispose: () => { } };
            },
        };
        onMount?.(fakeEditor, {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const notifyCursor = (target: HTMLTextAreaElement) => {
        const position = computeCursorPosition(target.value, target.selectionStart ?? 0);
        listenersRef.current.forEach((listener) => listener({ position }));
    };

    return (
        <textarea
            data-testid="monaco-editor-mock"
            data-language={language}
            aria-label="code editor"
            value={value}
            defaultValue={defaultValue}
            readOnly={options?.readOnly}
            onChange={(event) => {
                onChange?.(event.target.value);
                notifyCursor(event.target);
            }}
            onFocus={() => focusListenersRef.current.forEach((listener) => listener())}
            onBlur={() => blurListenersRef.current.forEach((listener) => listener())}
            onSelect={(event) => notifyCursor(event.target as HTMLTextAreaElement)}
            onClick={(event) => notifyCursor(event.target as HTMLTextAreaElement)}
            onKeyUp={(event) => notifyCursor(event.target as HTMLTextAreaElement)}
        />
    );
}

