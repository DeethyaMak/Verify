export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export function parsePositiveInteger(text: string): Result<number> {
  if (!/^[1-9][0-9]{0,8}$/.test(text)) {
    return { ok: false, error: "Enter a whole number from 1 to 999999999." };
  }
  return { ok: true, value: Number(text) };
}
