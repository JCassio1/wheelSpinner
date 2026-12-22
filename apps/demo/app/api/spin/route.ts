import { createSpinId, getActiveEntries, pickWeightedEntry } from "wheel-spinner/core";
import { spinRequestSchema, type SpinResponse } from "./schema";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "The request body must be JSON" }, { status: 400 });
  }

  const parsed = spinRequestSchema.safeParse(body);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 10).map(({ path, message }) => ({ path: path.join("."), message }));
    return Response.json({ error: "Invalid entries", issues }, { status: 400 });
  }

  const { entry } = pickWeightedEntry(getActiveEntries(parsed.data.entries));
  const result: SpinResponse = { winnerId: entry.id, spinId: createSpinId() };
  return Response.json(result);
}
