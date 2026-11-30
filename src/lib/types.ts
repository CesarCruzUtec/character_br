import { z } from "zod";

// Zod schema for a single character
export const CharacterSchema = z.object({
  id: z.union([z.string().min(1, "id must not be empty"), z.number()]),
  name: z.string(),
  images: z.array(z.url()).min(1, "At least one image is required"),
  music: z.url().optional(), // Direct audio file URL or YouTube URL
});

// Zod schema for the full roster
export const RosterSchema = z
  .array(CharacterSchema)
  .min(2, "At least 2 characters are required")
  .superRefine((roster, ctx) => {
    const seen = new Map<string, number>();
    roster.forEach((c, i) => {
      const key = String(c.id);
      const first = seen.get(key);
      if (first !== undefined) {
        ctx.addIssue({
          code: "custom",
          path: [i, "id"],
          message: `Duplicate id "${key}" (also used by item ${first})`,
        });
      } else {
        seen.set(key, i);
      }
    });
  });

export type Character = z.infer<typeof CharacterSchema>;
export type Roster = z.infer<typeof RosterSchema>;

/** Stable identity for a character (ids may be numbers or strings). */
export function charKey(c: Character): string {
  return String(c.id);
}

export function sameCharacter(a: Character | null | undefined, b: Character | null | undefined): boolean {
  return !!a && !!b && charKey(a) === charKey(b);
}

// Tournament types
export const MatchSchema = z.object({
  id: z.string(),
  character1: CharacterSchema,
  character2: CharacterSchema.nullable(), // null means bye
  winner: CharacterSchema.nullable(),
});

export const RoundSchema = z.object({
  roundNumber: z.number().int().positive(),
  name: z.string(),
  matches: z.array(MatchSchema).min(1),
});

export type Match = z.infer<typeof MatchSchema>;
export type Round = z.infer<typeof RoundSchema>;

/** Shape shared by persisted state, save slots and the autosave. */
export const TournamentSnapshotSchema = z
  .object({
    roster: z.array(CharacterSchema),
    rounds: z.array(RoundSchema),
    currentRoundIndex: z.number().int().min(0),
    currentMatchIndex: z.number().int().min(0),
    isComplete: z.boolean(),
    winner: CharacterSchema.nullable(),
    losersByRound: z.array(z.tuple([z.string(), z.array(CharacterSchema)])),
  })
  .refine(
    (s) =>
      s.rounds.length === 0 ||
      (s.currentRoundIndex < s.rounds.length &&
        s.currentMatchIndex < s.rounds[s.currentRoundIndex].matches.length),
    { message: "Round/match index out of range" }
  );

export const SaveSlotSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    pastebinId: z.string(),
    savedAt: z.number(),
  })
  .and(TournamentSnapshotSchema);

export type SaveSlot = z.infer<typeof SaveSlotSchema>;

// Round name helpers
export function getRoundName(roundNumber: number, totalRounds: number): string {
  if (roundNumber === totalRounds) return "Finals";
  if (roundNumber === totalRounds - 1) return "Semi-Finals";
  if (roundNumber === totalRounds - 2) return "Quarter-Finals";
  return `Round ${roundNumber}`;
}
