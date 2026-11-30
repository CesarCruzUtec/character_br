"use client";

import { createContext, useContext } from "react";
import { Character, Match, Round, SaveSlot } from "./types";

export type { SaveSlot };

export interface TournamentStore {
  roster: Character[];
  rounds: Round[];
  currentRoundIndex: number;
  currentMatchIndex: number;
  isComplete: boolean;
  winner: Character | null;
  losersByRound: Map<string, Character[]>;
  // Actions
  setRoster: (roster: Character[]) => void;
  startTournament: () => void;
  /**
   * Record a vote for the given match. Ignored unless `matchId` is the
   * current match and `winner` is one of its participants, so stale or
   * repeated clicks can't skip matches.
   */
  voteWinner: (winner: Character, matchId: string) => void;
  resetTournament: () => void;
  getCurrentMatch: () => { match: Match; round: Round } | null;
  isSorting: boolean;
  setIsSorting: (v: boolean) => void;
  isHydrated: boolean;
  musicEnabled: boolean;
  setMusicEnabled: (v: boolean) => void;
  // Save/Load
  currentPastebinId: string;
  setCurrentPastebinId: (id: string) => void;
  saveSlot: (name: string) => void;
  loadSlot: (slot: SaveSlot) => void;
  deleteSlot: (slotId: string) => void;
  loadAutosave: () => void;
}

export const TournamentContext = createContext<TournamentStore | null>(null);

export function useTournament(): TournamentStore {
  const ctx = useContext(TournamentContext);
  if (!ctx) {
    throw new Error("useTournament must be used within TournamentProvider");
  }
  return ctx;
}
