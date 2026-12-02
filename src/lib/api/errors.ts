import type { ApiErrorBody } from "./types";

/** An error answered by enervtek-core (or the /api/core route), in its standard shape. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;

  constructor(status: number, body: Partial<ApiErrorBody> | null) {
    const err = body?.error;
    super(err?.message ?? `Request failed (${status}).`);
    this.name = "ApiError";
    this.status = status;
    this.code = err?.code ?? "http_error";
    this.details = err?.details ?? {};
  }

  /** Field-level messages from a 422 `validation_error`, keyed by field name. */
  fieldErrors(): Record<string, string> {
    const list = this.details.errors;
    if (!Array.isArray(list)) return {};
    const out: Record<string, string> = {};
    for (const e of list as { loc?: unknown[]; msg?: string }[]) {
      const field = e.loc?.filter((p) => typeof p === "string" && p !== "body").at(-1);
      if (typeof field === "string" && e.msg && !out[field]) {
        out[field] = e.msg.replace(/^Value error, /, "");
      }
    }
    return out;
  }
}

/**
 * Plain-language messages for codes where the server's own message needs more guidance.
 * Anything else shows the server's message, which is already written for people.
 */
const FRIENDLY: Record<string, string> = {
  core_unreachable: "The EnervTek server can't be reached. Check that enervtek-core is running.",
  not_authenticated: "Your session has ended. Please log in again.",
  invalid_token: "Your session has ended. Please log in again.",
  idle_timeout: "You were logged out after 30 minutes without activity.",
  validation_error: "Some fields are invalid. Check the highlighted fields.",
  auth_service_unavailable: "The login service (Supabase) didn't respond. Try again in a moment.",
  invalid_register_map: "The register map has problems; they are listed below the table.",
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "forbidden" && error.details.code === "role_exceeds_own_permissions") {
      const missing = error.details.missing_permissions;
      return `You can only give a role whose permissions you hold yourself${
        Array.isArray(missing) ? ` (missing: ${missing.join(", ")})` : ""
      }.`;
    }
    if (error.code === "validation_error") {
      const fields = Object.entries(error.fieldErrors());
      if (fields.length === 1) return `${fields[0][0].replaceAll("_", " ")}: ${fields[0][1]}`;
    }
    return FRIENDLY[error.code] ?? error.message;
  }
  return "Something went wrong. Please try again.";
}

export interface RegisterProblem {
  code: string;
  message: string;
  index?: number;
}

export function registerProblems(error: unknown): RegisterProblem[] {
  if (!(error instanceof ApiError) || error.code !== "invalid_register_map") return [];
  const problems = error.details.problems;
  return Array.isArray(problems) ? (problems as RegisterProblem[]) : [];
}
