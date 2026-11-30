"use client";

import { Character, Match, Round, charKey, sameCharacter } from "@/lib/types";
import { useAccentColor } from "@/hooks/useAccentColor";

/**
 * Bracket view of a finished tournament.
 *
 * Rounds are re-drawn after each round, so winners don't sit in fixed bracket
 * slots; connectors are drawn from the match a character won to wherever they
 * play next (lines can cross). The champion's path is highlighted.
 */

const ROW_H = 30;
const MATCH_GAP = 14;
const MATCH_H = ROW_H * 2 + 1;
const COL_W = 196;
const COL_GAP = 56;
const HEADER_H = 28;

interface BracketTreeProps {
  rounds: Round[];
  champion: Character;
}

export function BracketTree({ rounds, champion }: BracketTreeProps) {
  if (rounds.length === 0) return null;

  const firstCount = rounds[0].matches.length;
  const bodyH = Math.max(firstCount * (MATCH_H + MATCH_GAP), MATCH_H + 40);
  const champX = rounds.length * (COL_W + COL_GAP);
  const width = champX + COL_W;
  const height = bodyH + HEADER_H;

  const matchTop = (roundIdx: number, matchIdx: number) => {
    const n = rounds[roundIdx].matches.length;
    const slot = bodyH / n;
    return HEADER_H + slot * (matchIdx + 0.5) - MATCH_H / 2;
  };
  const colX = (roundIdx: number) => roundIdx * (COL_W + COL_GAP);

  // Connectors: from each winner's match to their slot in the next round
  const paths: { d: string; champ: boolean; key: string }[] = [];
  rounds.forEach((round, r) => {
    if (r === 0) return;
    const prev = rounds[r - 1];
    round.matches.forEach((m, i) => {
      [m.character1, m.character2].forEach((c, row) => {
        if (!c) return;
        const srcIdx = prev.matches.findIndex((pm) => sameCharacter(pm.winner, c));
        if (srcIdx === -1) return;
        const x1 = colX(r - 1) + COL_W;
        const y1 = matchTop(r - 1, srcIdx) + MATCH_H / 2;
        const x2 = colX(r);
        const y2 = matchTop(r, i) + ROW_H / 2 + row * (ROW_H + 1);
        const mx = (x1 + x2) / 2;
        paths.push({
          d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`,
          champ: sameCharacter(c, champion),
          key: `${r}-${i}-${row}`,
        });
      });
    });
  });

  // Final match → champion
  const lastR = rounds.length - 1;
  const finalIdx = rounds[lastR].matches.findIndex((m) => sameCharacter(m.winner, champion));
  const champY = HEADER_H + bodyH / 2;
  if (finalIdx !== -1) {
    const x1 = colX(lastR) + COL_W;
    const y1 = matchTop(lastR, finalIdx) + MATCH_H / 2;
    const mx = (x1 + champX) / 2;
    paths.push({ d: `M${x1},${y1} C${mx},${y1} ${mx},${champY} ${champX},${champY}`, champ: true, key: "final" });
  }

  return (
    <div className="bracket-scroll overflow-x-auto pb-2 scrollbar-thin">
      <div className="relative mx-auto" style={{ width, height }}>
        <svg className="absolute inset-0" width={width} height={height} aria-hidden>
          {/* Non-champion connectors first so the champion path draws on top */}
          {paths
            .slice()
            .sort((a, b) => Number(a.champ) - Number(b.champ))
            .map((p) => (
              <path
                key={p.key}
                d={p.d}
                fill="none"
                stroke={p.champ ? "var(--accent)" : "var(--color-zinc-700)"}
                strokeWidth={p.champ ? 2.5 : 1.25}
                strokeLinecap="round"
              />
            ))}
        </svg>

        {rounds.map((round, r) => (
          <div key={round.roundNumber}>
            <div
              className="absolute truncate text-center text-[10px] font-semibold uppercase tracking-widest text-zinc-500"
              style={{ left: colX(r), top: 0, width: COL_W }}
            >
              {round.name}
            </div>
            {round.matches.map((m, i) => (
              <MatchBox
                key={m.id}
                match={m}
                champion={champion}
                style={{ left: colX(r), top: matchTop(r, i), width: COL_W, height: MATCH_H }}
              />
            ))}
          </div>
        ))}

        <div
          className="absolute truncate text-center text-[10px] font-semibold uppercase tracking-widest text-accent"
          style={{ left: champX, top: 0, width: COL_W }}
        >
          Champion
        </div>
        <ChampionBox champion={champion} style={{ left: champX, top: champY - 36, width: COL_W, height: 72 }} />
      </div>
    </div>
  );
}

function MatchBox({ match, champion, style }: { match: Match; champion: Character; style: React.CSSProperties }) {
  return (
    <div className="absolute overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900" style={style}>
      <Row character={match.character1} match={match} champion={champion} />
      <div className="h-px bg-zinc-800" />
      {match.character2 ? (
        <Row character={match.character2} match={match} champion={champion} />
      ) : (
        <div className="flex items-center px-2.5 text-[11px] italic text-zinc-600" style={{ height: ROW_H }}>
          bye
        </div>
      )}
    </div>
  );
}

function Row({ character, match, champion }: { character: Character; match: Match; champion: Character }) {
  const accent = useAccentColor(character);
  const won = sameCharacter(match.winner, character);
  const isChamp = charKey(character) === charKey(champion);
  return (
    <div
      className={`relative flex items-center gap-2 pl-2.5 pr-2 ${won ? "bg-zinc-800/60" : ""}`}
      style={{ height: ROW_H }}
      title={character.name}
    >
      {won && <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: accent }} aria-hidden />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={character.images[0]}
        alt=""
        className={`h-5 w-5 shrink-0 rounded-full object-cover ${won ? "" : "opacity-50 grayscale"}`}
      />
      <span
        className={`min-w-0 flex-1 truncate text-xs ${
          won ? (isChamp ? "font-semibold text-accent" : "font-medium text-white") : "text-zinc-500 line-through decoration-zinc-700"
        }`}
      >
        {character.name}
      </span>
      {won && <span className="text-[10px] text-zinc-500">✓</span>}
    </div>
  );
}

function ChampionBox({ champion, style }: { champion: Character; style: React.CSSProperties }) {
  const accent = useAccentColor(champion);
  return (
    <div
      className="absolute flex items-center gap-3 overflow-hidden rounded-xl border-2 border-accent bg-zinc-900 px-3 shadow-[0_0_30px_-8px_var(--accent)]"
      style={style}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={champion.images[0]}
        alt=""
        className="h-12 w-12 shrink-0 rounded-full object-cover"
        style={{ boxShadow: `0 0 0 2px ${accent}` }}
      />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-white" style={{ fontFamily: "var(--font-display)" }}>
          {champion.name}
        </p>
        <p className="text-[10px] uppercase tracking-widest text-accent">🏆 Winner</p>
      </div>
    </div>
  );
}
