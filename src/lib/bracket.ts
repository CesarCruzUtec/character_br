import { Character, Match, Round, charKey, getRoundName, sameCharacter } from "./types";

/**
 * Shuffle an array using Fisher-Yates algorithm
 */
export function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Generate a unique match ID
 */
function matchId(roundIndex: number, matchIndex: number): string {
  return `r${roundIndex}-m${matchIndex}`;
}

/**
 * Calculate total number of rounds needed.
 * Each round halves the field (rounding up for byes), so a field of n
 * needs ceil(log2(n)) rounds: 2 → 1 (Finals), 4 → 2, 8 → 3, 5 → 3.
 */
export function calculateTotalRounds(rosterSize: number): number {
  if (rosterSize < 2) return 1;
  return Math.ceil(Math.log2(rosterSize));
}

/** Ids of every character that has already received a bye. */
export function getByeRecipients(rounds: Round[]): Set<string> {
  const ids = new Set<string>();
  for (const round of rounds) {
    for (const match of round.matches) {
      if (match.character2 === null) ids.add(charKey(match.character1));
    }
  }
  return ids;
}

/**
 * Pair up characters into matches. With an odd count, the bye goes to a
 * character who hasn't had one yet (when possible), so byes are spread out.
 */
function buildRound(
  characters: Character[],
  roundNumber: number,
  totalRounds: number,
  hadBye: Set<string>
): Round {
  const shuffled = shuffleArray(characters);

  if (shuffled.length % 2 === 1) {
    const byeIndex = shuffled.findIndex((c) => !hadBye.has(charKey(c)));
    if (byeIndex !== -1) {
      const [byeChar] = shuffled.splice(byeIndex, 1);
      shuffled.push(byeChar);
    }
  }

  const matches: Match[] = [];
  for (let i = 0; i < shuffled.length; i += 2) {
    const id = matchId(roundNumber - 1, matches.length);
    if (i + 1 < shuffled.length) {
      matches.push({ id, character1: shuffled[i], character2: shuffled[i + 1], winner: null });
    } else {
      // Odd number: this character gets a bye and auto-advances
      matches.push({ id, character1: shuffled[i], character2: null, winner: shuffled[i] });
    }
  }

  return { roundNumber, name: getRoundName(roundNumber, totalRounds), matches };
}

/**
 * Create the first round from a roster of characters.
 */
export function createFirstRound(roster: Character[]): Round {
  return buildRound(roster, 1, calculateTotalRounds(roster.length), new Set());
}

/**
 * Create the next round from the winners of the current round
 */
export function createNextRound(
  winners: Character[],
  roundNumber: number,
  totalRounds: number,
  hadBye: Set<string> = new Set()
): Round {
  return buildRound(winners, roundNumber, totalRounds, hadBye);
}

/**
 * Get the losers from a round (characters that didn't win).
 * Compares by id, since persisted/loaded state doesn't preserve object identity.
 */
export function getRoundLosers(round: Round): Character[] {
  const losers: Character[] = [];
  for (const match of round.matches) {
    if (match.character2 === null) continue; // bye, no loser
    if (sameCharacter(match.winner, match.character1)) {
      losers.push(match.character2);
    } else if (sameCharacter(match.winner, match.character2)) {
      losers.push(match.character1);
    }
  }
  return losers;
}
