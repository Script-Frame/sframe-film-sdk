import type { Issue, Result } from "./lego-contract"

export class ValidationError extends Error {
  constructor(readonly issues: readonly Issue[]) {
    super(issues.map((i) => i.message).join(", "))
  }
}
export function fail(code: string, ...relatedIds: string[]): never {
  throw new ValidationError([{ code, message: [code, ...relatedIds].join(" "), relatedIds }])
}
export function attempt<T>(run: () => T): Result<T> {
  try {
    return { ok: true, value: run() }
  } catch (error) {
    if (error instanceof ValidationError) return { ok: false, issues: error.issues }
    return { ok: false, issues: [{ code: "INVALID_GRAPH", message: String(error), relatedIds: [] }] }
  }
}
export function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new ValidationError(result.issues)
  return result.value
}
