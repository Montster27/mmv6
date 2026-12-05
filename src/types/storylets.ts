import type { ResourceKey } from "@/core/resources/resourceKeys";
import type { EmbeddedGameId } from "@/domain/minigames/embeddedGames";

// ── Mini-game types ──────────────────────────────────────────────────────────

/** Built-in React games plus embedded (Pillowfort) games from EMBEDDED_GAMES. */
export type MiniGameType = "snake" | "caps" | "memory" | EmbeddedGameId;

export type MiniGameResult = {
  won: boolean;
  score: number;
};

/** Props contract every mini-game component must accept. */
export type MiniGameProps = {
  /** Called when the game ends. Shell routes result to outcome resolution. */
  onComplete: (result: MiniGameResult) => void;
  /** Adaptive difficulty 0–1. Higher = harder. */
  difficulty: number;
  /** Optional per-instance config overrides from the storylet. */
  config?: Record<string, unknown>;
};

export type EventEmission = {
  npc_id: string;
  type: string;
  magnitude?: number;
};

/**
 * Conditional `events_emitted` group. When a choice's `events_emitted` is an
 * array of these (instead of flat EventEmission[]), the engine evaluates each
 * group top-to-bottom against the walk's active flags.  First non-else match
 * fires. If nothing matched, all `condition.else` groups fire. Enables a
 * single terminal choice to vary social fallout by which friction micro-choice
 * was taken upstream (spec CODE-SPEC-period-stance-infrastructure §5, §Q3).
 */
export type ConditionalEmissionGroup = {
  condition: { flag?: string; all_flags?: string[]; else?: true };
  events: EventEmission[];
};

export type StoryletOutcome = {
  text?: string;
  deltas?: {
    energy?: number;
    stress?: number;
    vectors?: Record<string, number>;
    /** Resource grants (positive) or costs (negative) applied when this outcome fires. */
    resources?: Partial<Record<ResourceKey, number>>;
  };
  anomalies?: string[];
};

export type StoryletOutcomeOption = StoryletOutcome & {
  id: string;
  weight: number;
  modifiers?: {
    vector?: string;
    per10?: number;
  };
};

export type StoryletChoice = {
  id: string;
  label: string;
  // ── Deterministic outcome ─────────────────────────────────────────────────
  outcome?: StoryletOutcome;
  // ── Probabilistic outcomes ────────────────────────────────────────────────
  outcomes?: StoryletOutcomeOption[];
  check?: import("./checks").Check;
  // ── Navigation ────────────────────────────────────────────────────────────
  /** Jump to any storylet (same or different track). */
  targetStoryletId?: string;
  /** Advance to the next storylet within the same track. */
  next_key?: string | null;
  // ── Costs ─────────────────────────────────────────────────────────────────
  time_cost?: number;
  energy_cost?: number;
  /** Structured resource costs/rewards (arc-style, complementary to outcome.deltas). */
  costs?: {
    resources?: Partial<Record<ResourceKey, number>>;
    skill_points?: number;
    dispositions?: Record<string, number>;
  };
  rewards?: {
    resources?: Partial<Record<ResourceKey, number>>;
    skill_points?: number;
    dispositions?: Record<string, number>;
  };
  /** Gate: player must hold this resource at or above min to see choice. */
  requires_resource?: {
    key: ResourceKey;
    min: number;
  };
  /** Cost: deducted from this resource when choice is selected. */
  costs_resource?: {
    key: ResourceKey;
    amount: number;
  };
  // ── FSM effects (track-specific) ──────────────────────────────────────────
  /** Set the track's narrative state on track_progress. */
  sets_track_state?: { state: string };
  /** Mark a named opportunity type as expired. */
  sets_expired_opportunity?: "academic" | "social" | "financial";
  /** Shift the player's money band. */
  money_effect?: "improve" | "worsen";
  money_requirement?: "tight" | "okay" | "comfortable";
  outcome_type?: "success" | "fail" | "neutral";
  // ── Narrative / social ────────────────────────────────────────────────────
  reaction_text?: string | null;
  /** Alternate reaction text shown when the player has the skill from skill_modifier. */
  reaction_with_skill?: string | null;
  reaction_text_conditions?: Array<{
    if: Record<string, unknown>;
    text: string;
    relational_effects?: Record<string, Record<string, number>>;
    set_npc_memory?: Record<string, Record<string, boolean>>;
  }>;
  events_emitted?: EventEmission[] | ConditionalEmissionGroup[];
  identity_tags?: string[];
  // ── Skill system (Phase 2) ────────────────────────────────────────────────
  /**
   * Gate: player must have this skill trained to see this choice.
   * Hidden (not grayed) when unmet — consistent with requires_choice behavior.
   * min_level exists for forward-compatibility; Phase 2 treats all as binary (trained or not).
   */
  requires_skill?: { skill_id: string; min_level?: number };
  /**
   * When the player has this skill trained, the choice gains flavor or softened outcome.
   * The choice is always visible regardless. When active, reaction_with_skill replaces
   * reaction_text if provided.
   */
  skill_modifier?: { skill_id: string; effect: "unlock_variant" | "soften" };
  /**
   * Skill IDs that this choice represents practicing in-fiction.
   * When selected, subtracts PRACTICE_CREDIT_SECONDS from the matching active training skill.
   * Only accelerates the currently active skill — queued or trained skills are unaffected.
   */
  practices_skills?: string[];
  // ── Legacy skill fields (pre-Phase 2, not read by engine) ─────────────────
  /** @deprecated Use requires_skill instead */
  skill_requirement?: string;
  /** Skill web: grow skills when this choice is taken. */
  skill_growth?: Array<{ skill: string; increment: number }>;
  /** Skill web: require minimum skill levels to show/enable this choice. */
  skill_web_requirements?: Array<{ skill: string; min_level: number }>;
  precludes?: string[];
  /** Persistent cross-track facts set by a terminal choice. Separate from walk-local flags. */
  sets_flag?: string[];
  relational_effects?: Record<string, Record<string, number>>;
  set_npc_memory?: Record<string, Record<string, boolean>>;
  condition?: Record<string, unknown>;
  // ── Walk-flag gating (conversational node system) ─────────────────────────
  /** Show this choice only if the named walk-local flag was set during the node walk. */
  requires_flag?: string;
  /** Hide this choice if the named walk-local flag was set during the node walk. */
  excludes_flag?: string;
  // ── Mini-game trigger ──────────────────────────────────────────────────────
  /**
   * When present, selecting this choice launches a mini-game before resolving
   * the outcome. The game result (won/lost) determines which outcome fires.
   * Use with `outcomes` array containing `id: "success"` and `id: "failure"`.
   */
  mini_game?: {
    /** Which game to launch: "snake" | "caps" | "memory" | an EMBEDDED_GAMES id */
    type: MiniGameType;
    /** Optional per-instance overrides (e.g. custom win threshold). */
    config?: Record<string, unknown>;
  };
};

// ── Conversational node system ───────────────────────────────────────────────

/** Shared predicate shape used by node gates and by text/label variants. All
 *  listed predicates are AND-ed together; leaving a field undefined means
 *  "don't check this". */
export type NodeCondition = {
  /** Walk-local flag must be set. */
  flag?: string;
  /** Every walk-local flag in the list must be set. */
  all_flags?: string[];
  /** NPC memory key must be truthy. Format: "npc_id.memory_key". */
  npc_memory?: string;
  /** Player identity attribute must be one of the listed values. */
  identity?: {
    attribute: "race" | "gender" | "sexuality";
    in: string[];
  };
  /** Current arc-cumulative period_stance counter must meet threshold. */
  period_stance?: {
    tag: "challenged" | "deflected" | "absorbed";
    /** Default 1 — "at least one deposit of this tag". */
    min?: number;
  };
  /** Most-recent period_stance value across choice_log. */
  prior_period_stance?: "challenged" | "deflected" | "absorbed";
};

export type MicroChoice = {
  id: string;
  /** 3-8 words. Dialogue in quotes, actions as physical verbs. */
  label: string;
  /** Conditional overrides for label. First matching entry wins; falls back to `label`. */
  label_variants?: Array<{ condition: NodeCondition; label: string }>;
  /** Target node id, "choices" to show terminal choices, or "exit" to end. */
  next: string;
  /** Local flag set when this micro-choice is taken (persists only during node walk). */
  sets_flag?: string;
  set_npc_memory?: Record<string, Record<string, boolean>>;
  relational_effect?: Record<string, Record<string, number>>;
  identity_tags?: string[];
  /** Period-stance tag deposited when this micro-choice is taken. Bumps the
   *  counter on daily_states.period_stance_state and writes a PERIOD_STANCE
   *  event to choice_log. */
  period_stance?: "challenged" | "deflected" | "absorbed";
};

export type DialogueNode = {
  id: string;
  /** 1-4 sentences max. Fallback when no `text_variants` match. */
  text: string;
  /** Conditional overrides for body text. First matching entry wins; falls back to `text`. */
  text_variants?: Array<{ condition: NodeCondition; text: string }>;
  /** NPC id when this node is spoken by an NPC. Absent = narrator. */
  speaker?: string;
  /** Gate: node is skipped if condition not met. */
  condition?: NodeCondition;
  /** If present: show these micro-choices. If absent: show "Continue" auto-advance. */
  micro_choices?: MicroChoice[];
  /** Auto-advance target when no micro_choices. "choices" or null = show terminal choices. */
  next?: string;
  /** When condition is NOT met, advance here instead of `next`. Enables explicit
   *  if/else branching at gate nodes (e.g. quiz check routing pass vs fail). */
  else_next?: string;
};

export type Storylet = {
  _studio_revision?: number;
  id: string;
  slug: string;
  title: string;
  body: string;
  choices: StoryletChoice[];
  /** Optional conversational node tree. When present, renders as interactive dialogue
   *  instead of a flat prose block + choices. */
  nodes?: DialogueNode[] | null;
  is_active: boolean;
  created_at?: string;
  tags?: string[];
  requirements?: Record<string, unknown>;
  weight?: number;
  /**
   * NPC ids this storylet can introduce. On first encounter (NPC not yet met),
   * a brief intro blurb is prepended to the body. All listed NPCs are
   * auto-marked met after any choice is taken. No requires_npc_met gate needed.
   */
  introduces_npc?: string[];
  // ── Track membership ──────────────────────────────────────────────────────
  /** The track this storylet belongs to (null = standalone). */
  track_id?: string | null;
  /** Unique key within the track (used by track_progress.current_storylet_key). */
  storylet_key?: string | null;
  /** Display order within the track. */
  order_index?: number | null;
  /** Days after track start this storylet becomes due. */
  due_offset_days?: number | null;
  /** Window (days) in which this storylet can be completed after due day. */
  expires_after_days?: number | null;
  /** Default next storylet_key when no choice specifies one. */
  default_next_key?: string | null;
  // ── Segment / time-budget system ─────────────────────────────────────────
  /** Which day segment this storylet is available in. */
  segment?: 'morning' | 'afternoon' | 'evening' | 'night' | null;
  /** Hours deducted from daily budget (default 1). */
  time_cost_hours?: number | null;
  /** When true, surfaces as a conflict event when time budget is tight. */
  is_conflict?: boolean;
};

export type StoryletRun = {
  id: string;
  user_id: string;
  storylet_id: string;
  day_index: number;
  choice_id?: string | null;
  created_at?: string;
};
