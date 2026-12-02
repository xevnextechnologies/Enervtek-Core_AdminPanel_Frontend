import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError, errorMessage } from "./api/errors";

/**
 * Show a server error on the form: validation errors next to their fields, a conflict on
 * the field it is about, anything else as one message at the top. Returns that message.
 */
export function applyServerError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
  /** Error codes that belong to a single field, e.g. { slug_taken: "slug" }. */
  codeToField: Partial<Record<string, Path<T>>> = {},
): string | null {
  if (error instanceof ApiError) {
    const field = codeToField[error.code];
    if (field) {
      setError(field, { type: "server", message: error.message });
      return null;
    }
    const fieldErrors = error.fieldErrors();
    let placed = false;
    for (const [name, message] of Object.entries(fieldErrors)) {
      if ((fields as readonly string[]).includes(name)) {
        setError(name as Path<T>, { type: "server", message });
        placed = true;
      }
    }
    if (placed) return null;
  }
  return errorMessage(error);
}

/** An <input type="number"> value for react-hook-form: "" becomes null. */
export const numberOrNull = (v: unknown) => (v === "" || v === null || v === undefined ? null : Number(v));
