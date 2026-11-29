/** Hands the browser a file to download. */
export function saveFile(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Released a moment later: some browsers have not started reading it when click() returns.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
