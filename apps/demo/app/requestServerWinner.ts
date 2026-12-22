import type { RequestWinner } from "wheel-spinner";
import { spinResponseSchema } from "./api/spin/schema";

export const requestServerWinner: RequestWinner = async ({ entries }) => {
  const response = await fetch("/api/spin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entries: entries.map(({ id, label, weight }) => ({ id, label, weight })) }),
  });
  if (!response.ok) throw new Error(`The spin request failed with status ${response.status}`);
  return spinResponseSchema.parse(await response.json()).winnerId;
};
