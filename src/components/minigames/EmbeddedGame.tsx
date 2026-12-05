"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { MiniGameProps } from "@/types/storylets";
import {
  getEmbeddedGame,
  resolveRules,
  type EmbeddedGameId,
} from "@/domain/minigames/embeddedGames";

// Hosts a Pillowfort-exported game in an iframe and speaks bridge protocol v1
// with public/minigames/_bridge/mmv-bridge.js running inside it.

const PROTOCOL_VERSION = 1;
const LOAD_TIMEOUT_MS = 10_000;

type BridgeMessage =
  | { v: 1; type: "mmv:ready" }
  | { v: 1; type: "mmv:attempt"; attempt: number; attemptsLeft: number }
  | { v: 1; type: "mmv:result"; won: boolean; score: number };

function parseBridgeMessage(data: unknown): BridgeMessage | null {
  if (!data || typeof data !== "object") return null;
  const msg = data as Record<string, unknown>;
  if (msg.v !== PROTOCOL_VERSION) return null;
  switch (msg.type) {
    case "mmv:ready":
      return { v: 1, type: "mmv:ready" };
    case "mmv:attempt":
      return typeof msg.attempt === "number" && typeof msg.attemptsLeft === "number"
        ? { v: 1, type: "mmv:attempt", attempt: msg.attempt, attemptsLeft: msg.attemptsLeft }
        : null;
    case "mmv:result":
      return typeof msg.won === "boolean" && typeof msg.score === "number"
        ? { v: 1, type: "mmv:result", won: msg.won, score: msg.score }
        : null;
    default:
      return null;
  }
}

type EmbeddedGameProps = MiniGameProps & { gameId: EmbeddedGameId };

export default function EmbeddedGame({ gameId, difficulty, config, onComplete }: EmbeddedGameProps) {
  const entry = getEmbeddedGame(gameId);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const initSent = useRef(false);
  const completed = useRef(false);
  const [status, setStatus] = useState<"loading" | "running" | "failed">("loading");

  // Rules are fixed for the life of this round.
  const rules = useMemo(
    () => (entry ? resolveRules(entry, difficulty, config) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gameId]
  );

  useEffect(() => {
    if (!entry || !rules) return;

    const handleMessage = (event: MessageEvent) => {
      const frameWin = frameRef.current?.contentWindow;
      if (!frameWin || event.source !== frameWin) return;
      if (event.origin !== window.location.origin) return;
      const msg = parseBridgeMessage(event.data);
      if (!msg) return;

      if (msg.type === "mmv:ready" && !initSent.current) {
        initSent.current = true;
        frameWin.postMessage({ v: PROTOCOL_VERSION, type: "mmv:init", rules }, window.location.origin);
        setStatus("running");
        frameRef.current?.focus();
      } else if (msg.type === "mmv:result" && !completed.current) {
        completed.current = true;
        onComplete({ won: msg.won, score: msg.score });
      }
    };

    window.addEventListener("message", handleMessage);
    const timeout = window.setTimeout(() => {
      if (!initSent.current) setStatus("failed");
    }, LOAD_TIMEOUT_MS);

    return () => {
      window.removeEventListener("message", handleMessage);
      window.clearTimeout(timeout);
    };
  }, [entry, rules, onComplete]);

  if (!entry) {
    return <p className="font-mono text-xs text-red-400">Unknown game: {gameId}</p>;
  }

  if (status === "failed") {
    return (
      <div className="flex w-[min(90vw,720px)] flex-col items-center gap-3 border border-gray-700 bg-black p-8 font-mono text-sm text-gray-400">
        <p className="tracking-widest text-[#33ff33]">CABINET OUT OF ORDER</p>
        <p className="text-xs">The machine won&apos;t power up. You walk away.</p>
        <button
          type="button"
          onClick={() => {
            if (completed.current) return;
            completed.current = true;
            onComplete({ won: false, score: 0 });
          }}
          className="border border-gray-600 px-3 py-1 text-xs hover:border-gray-400 hover:text-gray-200"
        >
          [CONTINUE]
        </button>
      </div>
    );
  }

  return (
    <div
      className="relative w-[min(90vw,960px)] overflow-hidden border border-gray-800 bg-black"
      style={{ aspectRatio: String(entry.aspect) }}
    >
      {status === "loading" && (
        <div className="absolute inset-0 flex items-center justify-center font-mono text-xs tracking-widest text-[#33ff33]">
          WARMING UP…
        </div>
      )}
      <iframe
        ref={frameRef}
        src={entry.path}
        title={entry.label}
        allow="autoplay; fullscreen"
        className="absolute inset-0 h-full w-full border-0"
        onLoad={() => frameRef.current?.focus()}
      />
    </div>
  );
}
