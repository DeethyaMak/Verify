/** Stable DOM id for a file's section in the results, so other parts of the page can link to it. */
export function fileAnchorId(path: string): string {
    return `file-${encodeURIComponent(path)}`;
}

/** Opens the file's section if it is collapsed and scrolls it into view. A no-op for unknown paths. */
export function jumpToFile(path: string): void {
    const element = document.getElementById(fileAnchorId(path));
    if (!element) {
        return;
    }
    if (element instanceof HTMLDetailsElement) {
        element.open = true;
    }
    element.scrollIntoView?.({ behavior: "smooth", block: "start" });
    element.focus?.({ preventScroll: true });
}
