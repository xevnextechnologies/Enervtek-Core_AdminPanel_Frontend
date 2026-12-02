import "server-only";
import { z } from "zod";

/**
 * Server-side settings, validated once. Nothing here is prefixed NEXT_PUBLIC_, so none of it
 * is ever bundled into browser code.
 */
const schema = z.object({
  CORE_API_URL: z.url().transform((u) => u.replace(/\/+$/, "")),
  SUPABASE_URL: z.url().transform((u) => u.replace(/\/+$/, "")),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1, "SUPABASE_PUBLISHABLE_KEY is required"),
  APP_URL: z.url().transform((u) => u.replace(/\/+$/, "")),
});

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | undefined;

export function env(): ServerEnv {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment (see .env.example):\n  ${problems.join("\n  ")}`);
  }
  cached = parsed.data;
  return cached;
}
