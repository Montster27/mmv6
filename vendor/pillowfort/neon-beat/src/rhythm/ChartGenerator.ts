import { ChartNote, DifficultyConfig, DifficultyId, LaneIndex, RoutineSection } from '../types';

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  warmup: {
    id: 'warmup',
    label: 'WARM-UP',
    bpmMultiplier: 0.92,
    density: 1,
    starDrainPerMiss: 0.35,
  },
  pro: {
    id: 'pro',
    label: 'AEROBICS PRO',
    bpmMultiplier: 1.0,
    density: 2,
    starDrainPerMiss: 0.48,
  },
  turbo: {
    id: 'turbo',
    label: 'TURBO BURN',
    bpmMultiplier: 1.1,
    density: 3,
    starDrainPerMiss: 0.58,
  },
};

export const ROUTINE_SECTIONS: RoutineSection[] = [
  {
    name: 'WARM-UP BOUNCE',
    startBeat: 4,
    endBeat: 36,
    isRivalChallenge: false,
    pepTalk: 'LET\'S GO, SQUAD! KNEES HIGH, HIT THOSE ARROWS!',
  },
  {
    name: 'CARDIO GROOVE',
    startBeat: 36,
    endBeat: 56,
    isRivalChallenge: false,
    pepTalk: 'PUMP THOSE ARMS! MAKE THOSE LEG WARMERS GLOW!',
  },
  {
    name: 'RIVAL SHOWDOWN!',
    startBeat: 56,
    endBeat: 88,
    isRivalChallenge: true,
    pepTalk: 'ROXY CHROME CRASHED THE SET! OUT-DANCE HER NOW!',
  },
  {
    name: 'COOL-DOWN SIZZLE',
    startBeat: 88,
    endBeat: 108,
    isRivalChallenge: false,
    pepTalk: 'WAY TO BURN! KEEP THAT COMBO STREAK ALIVE!',
  },
  {
    name: 'PRIME-TIME FINALE!',
    startBeat: 108,
    endBeat: 136,
    isRivalChallenge: true,
    pepTalk: 'FINAL CAMERAS ROLLING! GIVE ME EVERYTHING YOU GOT!',
  },
];

export const TOTAL_ROUTINE_BEATS = 138;

// Classic 80s aerobics dance patterns (Left=0, Down=1, Up=2, Right=3)
const STEP_MOTIFS: LaneIndex[][] = [
  [0, 3, 0, 3], // Step-touch left-right
  [1, 2, 1, 2], // Squat and star-jump!
  [0, 1, 2, 3], // Wave sweep
  [3, 2, 1, 0], // Reverse wave
  [0, 2, 3, 2], // Grapevine bounce
  [1, 0, 1, 3], // Low lunge combos
];

export interface GeneratedRoutine {
  baseBpm: number;
  totalDurationSec: number;
  notes: ChartNote[];
  sections: RoutineSection[];
}

export function generateRoutine(difficultyId: DifficultyId): GeneratedRoutine {
  const diff = DIFFICULTIES[difficultyId];
  const baseBpm = Math.round(124 * diff.bpmMultiplier);
  const secPerBeat = 60 / baseBpm;
  const notes: ChartNote[] = [];
  let nextId = 1;

  // Deterministic pseudo-random helper for musical variety
  let seed = 1984;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (const section of ROUTINE_SECTIONS) {
    const rival = section.isRivalChallenge;
    for (let beat = section.startBeat; beat < section.endBeat; beat++) {
      const motif = STEP_MOTIFS[Math.floor((beat - section.startBeat) / 4) % STEP_MOTIFS.length];
      const lane = motif[beat % 4];

      notes.push({
        id: nextId++,
        beat,
        timeSec: beat * secPerBeat,
        lane,
        isRivalNote: rival,
        hit: false,
        missed: false,
      });

      // Add offbeat 8th-note syncopations depending on difficulty & rival challenge
      const offbeatChance =
        (diff.density === 1 ? 0.14 : diff.density === 2 ? 0.35 : 0.62) +
        (rival ? 0.28 : 0);

      if (beat % 2 === 1 && nextRand() < offbeatChance && beat + 0.5 < section.endBeat) {
        const offLane = ((lane + (nextRand() < 0.5 ? 1 : 3)) % 4) as LaneIndex;
        notes.push({
          id: nextId++,
          beat: beat + 0.5,
          timeSec: (beat + 0.5) * secPerBeat,
          lane: offLane,
          isRivalNote: rival,
          hit: false,
          missed: false,
        });
      }

      // Occasional double-step jump on major 8-beat phrase downbeats (Pro/Turbo or Rival)
      if (diff.density >= 2 && beat % 8 === 0 && beat > section.startBeat && rival) {
        const pairLane = (lane === 0 ? 3 : lane === 3 ? 0 : lane === 1 ? 2 : 1) as LaneIndex;
        notes.push({
          id: nextId++,
          beat,
          timeSec: beat * secPerBeat,
          lane: pairLane,
          isRivalNote: true,
          hit: false,
          missed: false,
        });
      }
    }
  }

  notes.sort((a, b) => a.timeSec - b.timeSec);

  return {
    baseBpm,
    totalDurationSec: TOTAL_ROUTINE_BEATS * secPerBeat,
    notes,
    sections: ROUTINE_SECTIONS,
  };
}
