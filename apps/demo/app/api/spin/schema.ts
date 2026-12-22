import { z } from "zod";

export const MAX_ENTRIES = 10_000;

const entrySchema = z.object({
  id: z.string().min(1).max(200),
  label: z.string().max(500),
  weight: z.number().positive().optional(),
  disabled: z.boolean().optional(),
});

export const spinRequestSchema = z.object({
  entries: z
    .array(entrySchema)
    .max(MAX_ENTRIES)
    .refine((entries) => new Set(entries.map((entry) => entry.id)).size === entries.length, {
      error: "Entry ids must be unique",
    })
    .refine((entries) => entries.some((entry) => !entry.disabled), {
      error: "At least one active entry is needed",
    }),
});

export const spinResponseSchema = z.object({
  winnerId: z.string().min(1),
  spinId: z.string().min(1),
});

export type SpinResponse = z.infer<typeof spinResponseSchema>;
