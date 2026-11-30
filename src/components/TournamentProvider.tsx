"use client";

import { useCallback, useEffect, useReducer, useState } from "react";
import { z } from "zod";
import { Character, Round, SaveSlot, TournamentSnapshotSchema, sameCharacter } from "@/lib/types";
import { TournamentContext, TournamentStore } from "@/lib/store";
import {
  createFirstRound,
  createNextRound,
  calculateTotalRounds,
  getByeRecipients,
  getRoundLosers,
} from "@/lib/bracket";
import {
  addSaveSlot,
  removeSaveSlot,
  setAutosave,
  clearAutosave,
  getAutosave,
  storageGet,
  storageSet,
  storageRemove,
} from "@/lib/saves";

const STORAGE_KEY = "tournament_state";

// ─── State & reducer ───────────────────────────────────────────────────────

interface TournamentState {
  isHydrated: boolean;
  roster: Character[];
  rounds: Round[];
  currentRoundIndex: number;
  currentMatchIndex: number;
  isComplete: boolean;
  winner: Character | null;
  losersByRound: Map<string, Character[]>;
  isSorting: boolean;
  currentPastebinId: string;
}

const initialState: TournamentState = {
  isHydrated: false,
  roster: [],
  rounds: [],
  currentRoundIndex: 0,
  currentMatchIndex: 0,
  isComplete: false,
  winner: null,
  losersByRound: new Map(),
  isSorting: false,
  currentPastebinId: "",
};

type Action =
  | { type: "hydrate"; state: Omit<TournamentState, "isHydrated"> | null }
  | { type: "setRoster"; roster: Character[] }
  | { type: "start" }
  | { type: "vote"; winner: Character; matchId: string }
  | { type: "setSorting"; value: boolean }
  | { type: "setPastebinId"; id: string }
  | { type: "reset" };

/** Moves past the current match, creating the next round or finishing as needed. */
function advance(state: TournamentState): TournamentState {
  const round = state.rounds[state.currentRoundIndex];
  if (!round) return state;

  if (state.currentMatchIndex + 1 < round.matches.length) {
    return { ...state, currentMatchIndex: state.currentMatchIndex + 1 };
  }

  // Round complete: record losers
  const losersByRound = new Map(state.losersByRound);
  losersByRound.set(round.name, getRoundLosers(round));

  const winners = round.matches
    .map((m) => m.winner)
    .filter((w): w is Character => w !== null);

  if (winners.length <= 1) {
    return {
      ...state,
      losersByRound,
      winner: winners[0] ?? null,
      isComplete: true,
    };
  }

  const nextRound = createNextRound(
    winners,
    round.roundNumber + 1,
    calculateTotalRounds(state.roster.length),
    getByeRecipients(state.rounds)
  );

  return {
    ...state,
    losersByRound,
    rounds: [...state.rounds, nextRound],
    currentRoundIndex: state.currentRoundIndex + 1,
    currentMatchIndex: 0,
    isSorting: true,
  };
}

function reducer(state: TournamentState, action: Action): TournamentState {
  switch (action.type) {
    case "hydrate":
      return { ...(action.state ?? state), isHydrated: true };

    case "setRoster":
      return {
        ...initialState,
        isHydrated: state.isHydrated,
        roster: action.roster,
        currentPastebinId: state.currentPastebinId,
      };

    case "start":
      if (state.roster.length < 2) return state;
      return {
        ...state,
        rounds: [createFirstRound(state.roster)],
        currentRoundIndex: 0,
        currentMatchIndex: 0,
        isComplete: false,
        winner: null,
        losersByRound: new Map(),
        isSorting: true,
      };

    case "vote": {
      if (state.isComplete || state.isSorting) return state;
      const round = state.rounds[state.currentRoundIndex];
      const match = round?.matches[state.currentMatchIndex];
      // Guard against stale/double clicks: only the current match may be voted on
      if (!match || match.id !== action.matchId) return state;
      const participant = [match.character1, match.character2].find((c) =>
        sameCharacter(c, action.winner)
      );
      if (!participant) return state;

      const matches = [...round.matches];
      matches[state.currentMatchIndex] = { ...match, winner: participant };
      const rounds = [...state.rounds];
      rounds[state.currentRoundIndex] = { ...round, matches };
      return advance({ ...state, rounds });
    }

    case "setSorting":
      return { ...state, isSorting: action.value };

    case "setPastebinId":
      return { ...state, currentPastebinId: action.id };

    case "reset":
      return { ...initialState, isHydrated: state.isHydrated };
  }
}

// ─── Persistence ───────────────────────────────────────────────────────────

const PersistedStateSchema = TournamentSnapshotSchema.and(
  z.object({ isSorting: z.boolean(), currentPastebinId: z.string().catch("") })
);

function loadState(): Omit<TournamentState, "isHydrated"> | null {
  try {
    const raw = storageGet(STORAGE_KEY);
    if (!raw) return null;
    const result = PersistedStateSchema.safeParse(JSON.parse(raw));
    if (!result.success) return null;
    return { ...result.data, losersByRound: new Map(result.data.losersByRound) };
  } catch {
    return null;
  }
}

function toSnapshot(state: TournamentState) {
  return {
    roster: state.roster,
    rounds: state.rounds,
    currentRoundIndex: state.currentRoundIndex,
    currentMatchIndex: state.currentMatchIndex,
    isComplete: state.isComplete,
    winner: state.winner,
    losersByRound: Array.from(state.losersByRound.entries()),
  };
}

function fromSlot(slot: SaveSlot): Omit<TournamentState, "isHydrated"> {
  return {
    roster: slot.roster,
    rounds: slot.rounds,
    currentRoundIndex: slot.currentRoundIndex,
    currentMatchIndex: slot.currentMatchIndex,
    isComplete: slot.isComplete,
    winner: slot.winner,
    losersByRound: new Map(slot.losersByRound),
    isSorting: false,
    currentPastebinId: slot.pastebinId,
  };
}

// ─── Provider ──────────────────────────────────────────────────────────────

export function TournamentProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [musicEnabled, setMusicEnabled] = useState(true);

  // Load persisted state after hydration to avoid SSR mismatch
  useEffect(() => {
    dispatch({ type: "hydrate", state: loadState() });
  }, []);

  // Persist state whenever it changes. Completed tournaments are kept too,
  // so refreshing /summary still shows the result.
  const { isHydrated } = state;
  useEffect(() => {
    if (!isHydrated) return;
    if (state.roster.length === 0 && state.rounds.length === 0) return;
    storageSet(
      STORAGE_KEY,
      JSON.stringify({
        ...toSnapshot(state),
        isSorting: state.isSorting,
        currentPastebinId: state.currentPastebinId,
      })
    );

    // Autosave in-progress tournaments; clear it once finished
    if (state.isComplete) {
      clearAutosave();
    } else if (state.roster.length >= 2 && state.rounds.length > 0) {
      setAutosave({
        id: "autosave",
        name: "Autosave",
        pastebinId: state.currentPastebinId,
        savedAt: Date.now(),
        ...toSnapshot(state),
      });
    }
  }, [state, isHydrated]);

  const setRoster = useCallback((roster: Character[]) => dispatch({ type: "setRoster", roster }), []);
  const startTournament = useCallback(() => dispatch({ type: "start" }), []);
  const voteWinner = useCallback(
    (winner: Character, matchId: string) => dispatch({ type: "vote", winner, matchId }),
    []
  );
  const setIsSorting = useCallback((value: boolean) => dispatch({ type: "setSorting", value }), []);
  const setCurrentPastebinId = useCallback((id: string) => dispatch({ type: "setPastebinId", id }), []);

  const resetTournament = useCallback(() => {
    dispatch({ type: "reset" });
    storageRemove(STORAGE_KEY);
    clearAutosave();
  }, []);

  const { rounds, currentRoundIndex, currentMatchIndex } = state;
  const getCurrentMatch = useCallback(() => {
    const round = rounds[currentRoundIndex];
    const match = round?.matches[currentMatchIndex];
    return match ? { match, round } : null;
  }, [rounds, currentRoundIndex, currentMatchIndex]);

  const saveSlot = useCallback(
    (name: string) => {
      if (state.roster.length < 2) return;
      addSaveSlot({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name,
        pastebinId: state.currentPastebinId,
        savedAt: Date.now(),
        ...toSnapshot(state),
      });
    },
    [state]
  );

  const loadSlot = useCallback((slot: SaveSlot) => {
    dispatch({ type: "hydrate", state: fromSlot(slot) });
  }, []);

  const deleteSlot = useCallback((slotId: string) => {
    removeSaveSlot(slotId);
  }, []);

  const loadAutosave = useCallback(() => {
    const slot = getAutosave();
    if (slot) dispatch({ type: "hydrate", state: fromSlot(slot) });
  }, []);

  const store: TournamentStore = {
    roster: state.roster,
    rounds: state.rounds,
    currentRoundIndex: state.currentRoundIndex,
    currentMatchIndex: state.currentMatchIndex,
    isComplete: state.isComplete,
    winner: state.winner,
    losersByRound: state.losersByRound,
    setRoster,
    startTournament,
    voteWinner,
    resetTournament,
    getCurrentMatch,
    isSorting: state.isSorting,
    setIsSorting,
    isHydrated,
    musicEnabled,
    setMusicEnabled,
    currentPastebinId: state.currentPastebinId,
    setCurrentPastebinId,
    saveSlot,
    loadSlot,
    deleteSlot,
    loadAutosave,
  };

  return (
    <TournamentContext.Provider value={store}>
      {children}
    </TournamentContext.Provider>
  );
}
