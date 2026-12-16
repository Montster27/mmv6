import type {
  Storylet,
  StoryletChoice,
  StoryletOutcome,
  StoryletOutcomeOption,
} from "@/types/storylets";
import type { Check } from "@/types/checks";
import type { JsonObject } from "@/types/vectors";
import { EMBEDDED_OVERRIDE_KEYS, isEmbeddedGame, isMiniGameType } from "@/domain/minigames/embeddedGames";

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function coerceChoice(raw: unknown): StoryletChoice | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (!isString(obj.id) || !isString(obj.label)) return null;
  const outcome = obj.outcome;
  const outcomeObj =
    outcome && typeof outcome === "object" && !Array.isArray(outcome)
      ? (outcome as JsonObject)
      : undefined;
  const outcomesRaw = Array.isArray(obj.outcomes) ? obj.outcomes : undefined;
  const outcomes = outcomesRaw
    ?.map((item) => coerceOutcomeOption(item))
    .filter((item): item is StoryletOutcomeOption => Boolean(item));
  const checkRaw =
    obj.check && typeof obj.check === "object" && !Array.isArray(obj.check)
      ? (obj.check as Check)
      : undefined;
  const targetStoryletId = isString(obj.targetStoryletId)
    ? obj.targetStoryletId
    : undefined;
  const timeCost =
    typeof obj.time_cost === "number" ? obj.time_cost : undefined;
  const energyCost =
    typeof obj.energy_cost === "number" ? obj.energy_cost : undefined;
  const reactionText = isString(obj.reaction_text)
    ? obj.reaction_text
    : undefined;
  const reactionConditions = Array.isArray(obj.reaction_text_conditions)
    ? (obj.reaction_text_conditions as any)
    : undefined;
  const eventsEmitted = Array.isArray(obj.events_emitted)
    ? (obj.events_emitted as any)
    : undefined;
  const identityTags = Array.isArray(obj.identity_tags)
    ? (obj.identity_tags as string[])
    : undefined;
  const skillModifier =
    obj.skill_modifier && typeof obj.skill_modifier === "object" && !Array.isArray(obj.skill_modifier)
      ? (obj.skill_modifier as { skill_id: string; effect: "unlock_variant" | "soften" })
      : undefined;
  const requiresSkill =
    obj.requires_skill && typeof obj.requires_skill === "object" && !Array.isArray(obj.requires_skill)
      ? (obj.requires_skill as { skill_id: string; min_level?: number })
      : undefined;
  const reactionWithSkill = isString(obj.reaction_with_skill)
    ? obj.reaction_with_skill
    : undefined;
  const practicesSkills = Array.isArray(obj.practices_skills)
    ? (obj.practices_skills as string[])
    : undefined;
  const precludes = Array.isArray(obj.precludes)
    ? (obj.precludes as string[])
    : undefined;
  const relationalEffects =
    obj.relational_effects && typeof obj.relational_effects === "object"
      ? (obj.relational_effects as Record<string, Record<string, number>>)
      : undefined;
  const setNpcMemory =
    obj.set_npc_memory && typeof obj.set_npc_memory === "object"
      ? (obj.set_npc_memory as Record<string, Record<string, boolean>>)
      : undefined;
  const requiresResource =
    obj.requires_resource &&
    typeof obj.requires_resource === "object" &&
    !Array.isArray(obj.requires_resource)
      ? (obj.requires_resource as { key: any; min: number })
      : undefined;
  const costsResource =
    obj.costs_resource &&
    typeof obj.costs_resource === "object" &&
    !Array.isArray(obj.costs_resource)
      ? (obj.costs_resource as { key: any; amount: number })
      : undefined;
  return {
    id: obj.id,
    label: obj.label,
    outcome: outcomeObj as StoryletOutcome | undefined,
    outcomes,
    check: checkRaw,
    targetStoryletId,
    time_cost: timeCost,
    energy_cost: energyCost,
    reaction_text: reactionText,
    reaction_text_conditions: reactionConditions,
    events_emitted: eventsEmitted,
    identity_tags: identityTags,
    skill_modifier: skillModifier,
    requires_skill: requiresSkill,
    reaction_with_skill: reactionWithSkill,
    practices_skills: practicesSkills,
    precludes,
    sets_flag: Array.isArray(obj.sets_flag) ? obj.sets_flag.filter((flag): flag is string => typeof flag === "string") : undefined,
    relational_effects: relationalEffects,
    set_npc_memory: setNpcMemory,
    requires_resource: requiresResource,
    costs_resource: costsResource,
    requires_flag: isString(obj.requires_flag) ? obj.requires_flag : undefined,
    excludes_flag: isString(obj.excludes_flag) ? obj.excludes_flag : undefined,
    mini_game: coerceMiniGame(obj.mini_game),
  };
}

function coerceMiniGame(raw: unknown): StoryletChoice["mini_game"] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  if (!isMiniGameType(obj.type)) return undefined;
  const config =
    obj.config && typeof obj.config === "object" && !Array.isArray(obj.config)
      ? (obj.config as Record<string, unknown>)
      : undefined;
  return { type: obj.type, config };
}

/** Problems with a choice's `mini_game`, as human-readable messages keyed by field. */
export function miniGameIssues(raw: unknown): { field: string; message: string }[] {
  if (raw === undefined || raw === null) return [];
  if (typeof raw !== "object" || Array.isArray(raw)) {
    return [{ field: "mini_game", message: "Mini-game must be an object" }];
  }
  const obj = raw as Record<string, unknown>;
  const issues: { field: string; message: string }[] = [];
  if (!isMiniGameType(obj.type)) {
    issues.push({ field: "mini_game.type", message: `Unknown mini-game type: ${String(obj.type)}` });
  }
  if (obj.config !== undefined && (typeof obj.config !== "object" || obj.config === null || Array.isArray(obj.config))) {
    issues.push({ field: "mini_game.config", message: "Mini-game config must be an object" });
  } else if (obj.config && isString(obj.type) && isEmbeddedGame(obj.type)) {
    const config = obj.config as Record<string, unknown>;
    for (const key of EMBEDDED_OVERRIDE_KEYS) {
      const v = config[key];
      if (v !== undefined && !(typeof v === "number" && Number.isFinite(v) && v > 0)) {
        issues.push({ field: `mini_game.config.${key}`, message: `${key} must be a positive number` });
      }
    }
  }
  return issues;
}

function coerceOutcomeOption(raw: unknown): StoryletOutcomeOption | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (!isString(obj.id)) return null;
  if (typeof obj.weight !== "number") return null;
  const outcome = obj as JsonObject;
  return outcome as StoryletOutcomeOption;
}

export function coerceStoryletRow(row: any): Storylet {
  const choicesRaw = Array.isArray(row?.choices) ? row.choices : [];
  const choices: StoryletChoice[] = choicesRaw
    .map(coerceChoice)
    .filter((c: StoryletChoice | null): c is StoryletChoice => Boolean(c));

  return {
    id: isString(row?.id) ? row.id : "",
    slug: isString(row?.slug) ? row.slug : "",
    title: isString(row?.title) ? row.title : "",
    body: isString(row?.body) ? row.body : "",
    choices,
    is_active: Boolean(row?.is_active),
    created_at: isString(row?.created_at) ? row.created_at : undefined,
    tags: Array.isArray(row?.tags)
      ? (row.tags as unknown[]).filter((t) => typeof t === "string") as string[]
      : [],
    requirements:
      row?.requirements && typeof row.requirements === "object"
        ? (row.requirements as Record<string, unknown>)
        : {},
    weight: typeof row?.weight === "number" ? row.weight : 100,
    introduces_npc: Array.isArray(row?.introduces_npc)
      ? (row.introduces_npc as unknown[]).filter((v) => typeof v === "string") as string[]
      : undefined,
    // Track membership fields — preserved so edits don't silently clear them
    track_id: isString(row?.track_id) ? row.track_id : (row?.track_id === null ? null : undefined),
    storylet_key: isString(row?.storylet_key) ? row.storylet_key : (row?.storylet_key === null ? null : undefined),
    order_index: typeof row?.order_index === "number" ? row.order_index : undefined,
    due_offset_days: typeof row?.due_offset_days === "number" ? row.due_offset_days : undefined,
    expires_after_days: typeof row?.expires_after_days === "number" ? row.expires_after_days : undefined,
    default_next_key: isString(row?.default_next_key) ? row.default_next_key : (row?.default_next_key === null ? null : undefined),
    // Segment / time-budget fields
    segment: isString(row?.segment) ? row.segment as Storylet["segment"] : (row?.segment === null ? null : undefined),
    time_cost_hours: typeof row?.time_cost_hours === "number" ? row.time_cost_hours : undefined,
    is_conflict: typeof row?.is_conflict === "boolean" ? row.is_conflict : undefined,
    // Conversational nodes
    nodes: Array.isArray(row?.nodes) ? row.nodes : (row?.nodes === null ? null : undefined),
  };
}

export function validateStorylet(
  input: unknown
): { ok: true; value: Storylet } | { ok: false; errors: string[] } {
  const { errors } = validateStoryletIssues(input);
  if (errors.length) {
    return { ok: false, errors: errors.map((err) => err.message) };
  }
  return { ok: true, value: input as Storylet };
}

export type ValidationIssue = {
  storyletId: string;
  slug: string;
  path: string;
  message: string;
};

const KNOWN_REQUIREMENT_KEYS = new Set([
  "audit",
  "min_day_index",
  "max_day_index",
  "trigger_phase",
  "requires_tags_any",
  "vectors_min",
  "min_season_index",
  "max_season_index",
  "seasons_any",
  "audience",
  "max_total_runs",
  "requires_npc_met",
  "requires_npc_not_met",
  "requires_not_precluded",
  "requires_choice",
  "requires_flag",
  "requires_skill",
  "requires_storylets",
  "requires_any_storylets",
  "excludes_storylets",
  // Resource gates
  "requires_cash_min",
  "requires_knowledge_min",
  "requires_social_leverage_min",
  "requires_physical_resilience_min",
  "requires_money_band",
]);

const RESOURCE_GATE_KEYS = new Set([
  "cashOnHand",
  "knowledge",
  "socialLeverage",
  "physicalResilience",
  "energy",
  "stress",
]);

/**
 * NPCs that begin the game unmet. Body text and choice labels must not reveal
 * their names before the player meets them.
 * Format: [word-boundary regex, npc_id, display name for messages]
 */
const GUARDED_NPC_NAMES: [RegExp, string, string][] = [
  [/\bDoug\b/, "npc_floor_doug", "Doug"],
  [/\bMarsh\b/, "npc_prof_marsh", "Marsh"],
  [/\bPriya\b/, "npc_studious_priya", "Priya"],
  [/\bKeith\b/, "npc_floor_keith", "Keith"],
  [/\bJordan\b/, "npc_ambiguous_jordan", "Jordan"],
  [/\bScott\b/, "npc_roommate_scott", "Scott"],
  [/\bGlenn\b/, "npc_contact_glenn", "Glenn"],
];

function addIssue(
  list: ValidationIssue[],
  storylet: Partial<Storylet>,
  path: string,
  message: string
) {
  list.push({
    storyletId: isString(storylet.id) ? storylet.id : "",
    slug: isString(storylet.slug) ? storylet.slug : "",
    path,
    message,
  });
}

export function validateStoryletIssues(
  input: unknown
): { errors: ValidationIssue[]; warnings: ValidationIssue[] } {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  if (!input || typeof input !== "object") {
    return {
      errors: [
        {
          storyletId: "",
          slug: "",
          path: "storylet",
          message: "Storylet is not an object",
        },
      ],
      warnings: [],
    };
  }
  const storylet = input as Storylet;

  for (const field of ["due_offset_days", "expires_after_days"] as const) {
    const value = storylet[field];
    if (value != null && (!Number.isInteger(value) || value < 0)) {
      addIssue(errors, storylet, field, `${field} must be a nonnegative whole number`);
    }
  }

  if (!isString(storylet.id) || !storylet.id) {
    addIssue(errors, storylet, "id", "Missing id");
  }
  if (!isString(storylet.slug) || !storylet.slug) {
    addIssue(errors, storylet, "slug", "Missing slug");
  }
  if (!isString(storylet.title) || !storylet.title) {
    addIssue(errors, storylet, "title", "Missing title");
  }
  if (!isString(storylet.body) || !storylet.body) {
    addIssue(errors, storylet, "body", "Missing body");
  } else if (storylet.body.length > 2000) {
    addIssue(warnings, storylet, "body", "Body is unusually long");
  }

  if (!Array.isArray(storylet.choices)) {
    addIssue(errors, storylet, "choices", "Choices must be an array");
  } else {
    if (storylet.choices.length === 0) {
      addIssue(errors, storylet, "choices", "Choices must be non-empty");
    }
    const choiceIds = new Set<string>();
    storylet.choices.forEach((choice, idx) => {
      if (!choice || typeof choice !== "object") {
        addIssue(errors, storylet, `choices[${idx}]`, "Choice is not an object");
        return;
      }
      if (!isString((choice as any).id) || !(choice as any).id) {
        addIssue(errors, storylet, `choices[${idx}].id`, "Choice missing id");
      } else if (choiceIds.has((choice as any).id)) {
        addIssue(errors, storylet, `choices[${idx}].id`, "Choice id must be unique");
      } else {
        choiceIds.add((choice as any).id);
      }
      if (!isString((choice as any).label) || !(choice as any).label) {
        addIssue(errors, storylet, `choices[${idx}].label`, "Choice missing label");
      }
      for (const issue of miniGameIssues((choice as { mini_game?: unknown }).mini_game)) {
        addIssue(errors, storylet, `choices[${idx}].${issue.field}`, issue.message);
      }
      if (
        (choice as any).outcome &&
        (typeof (choice as any).outcome !== "object" ||
          Array.isArray((choice as any).outcome))
      ) {
        addIssue(
          errors,
          storylet,
          `choices[${idx}].outcome`,
          "Outcome must be an object if present"
        );
      } else if ((choice as any).outcome?.anomalies) {
        const anomalies = (choice as any).outcome.anomalies;
        if (!Array.isArray(anomalies) || anomalies.some((a: any) => !isString(a))) {
          addIssue(
            errors,
            storylet,
            `choices[${idx}].outcome.anomalies`,
            "Outcome anomalies must be an array of strings"
          );
        }
      }
      if ((choice as any).outcomes) {
        if (!Array.isArray((choice as any).outcomes)) {
          addIssue(
            errors,
            storylet,
            `choices[${idx}].outcomes`,
            "Outcomes must be an array if present"
          );
        } else if ((choice as any).outcomes.length === 0) {
          addIssue(
            errors,
            storylet,
            `choices[${idx}].outcomes`,
            "Outcomes must be non-empty"
          );
        } else {
          const outcomeIds = new Set<string>();
          let weightSum = 0;
          (choice as any).outcomes.forEach((outcome: any, oIdx: number) => {
            if (!outcome || typeof outcome !== "object") {
              addIssue(
                errors,
                storylet,
                `choices[${idx}].outcomes[${oIdx}]`,
                "Outcome is not an object"
              );
              return;
            }
            if (!isString(outcome.id) || !outcome.id) {
              addIssue(
                errors,
                storylet,
                `choices[${idx}].outcomes[${oIdx}].id`,
                "Outcome missing id"
              );
            } else if (outcomeIds.has(outcome.id)) {
              addIssue(
                errors,
                storylet,
                `choices[${idx}].outcomes[${oIdx}].id`,
                "Outcome id must be unique"
              );
            } else {
              outcomeIds.add(outcome.id);
            }
            if (typeof outcome.weight !== "number" || outcome.weight <= 0) {
              addIssue(
                errors,
                storylet,
                `choices[${idx}].outcomes[${oIdx}].weight`,
                "Outcome weight must be > 0"
              );
            } else {
              weightSum += outcome.weight;
            }
            if (outcome.modifiers) {
              if (typeof outcome.modifiers !== "object" || Array.isArray(outcome.modifiers)) {
                addIssue(
                  errors,
                  storylet,
                  `choices[${idx}].outcomes[${oIdx}].modifiers`,
                  "Modifiers must be an object"
                );
              } else {
                if (
                  outcome.modifiers.vector !== undefined &&
                  !isString(outcome.modifiers.vector)
                ) {
                  addIssue(
                    errors,
                    storylet,
                    `choices[${idx}].outcomes[${oIdx}].modifiers.vector`,
                    "Modifiers.vector must be a string"
                  );
                }
                if (
                  outcome.modifiers.per10 !== undefined &&
                  typeof outcome.modifiers.per10 !== "number"
                ) {
                  addIssue(
                    errors,
                    storylet,
                    `choices[${idx}].outcomes[${oIdx}].modifiers.per10`,
                    "Modifiers.per10 must be a number"
                  );
                }
              }
            }
            if (outcome.anomalies) {
              if (!Array.isArray(outcome.anomalies)) {
                addIssue(
                  errors,
                  storylet,
                  `choices[${idx}].outcomes[${oIdx}].anomalies`,
                  "Outcome anomalies must be an array"
                );
              } else if (outcome.anomalies.some((a: any) => !isString(a))) {
                addIssue(
                  errors,
                  storylet,
                  `choices[${idx}].outcomes[${oIdx}].anomalies`,
                  "Outcome anomalies must be strings"
                );
              }
            }
          });
          if (weightSum > 1000) {
            addIssue(
              warnings,
              storylet,
              `choices[${idx}].outcomes`,
              "Total outcome weight is unusually high"
            );
          }
        }
      }
      // ── requires_resource ─────────────────────────────────────────────────
      if ((choice as any).requires_resource !== undefined) {
        const rr = (choice as any).requires_resource;
        if (!rr || typeof rr !== "object" || Array.isArray(rr)) {
          addIssue(
            errors, storylet, `choices[${idx}].requires_resource`,
            "requires_resource must be an object with {key, min}"
          );
        } else {
          if (!isString(rr.key) || !RESOURCE_GATE_KEYS.has(rr.key)) {
            addIssue(
              errors, storylet, `choices[${idx}].requires_resource.key`,
              `requires_resource.key must be one of: ${[...RESOURCE_GATE_KEYS].join(", ")}`
            );
          }
          if (typeof rr.min !== "number" || rr.min <= 0) {
            addIssue(
              errors, storylet, `choices[${idx}].requires_resource.min`,
              "requires_resource.min must be a positive number"
            );
          }
        }
      }
      // ── costs_resource ────────────────────────────────────────────────────
      if ((choice as any).costs_resource !== undefined) {
        const cr = (choice as any).costs_resource;
        if (!cr || typeof cr !== "object" || Array.isArray(cr)) {
          addIssue(
            errors, storylet, `choices[${idx}].costs_resource`,
            "costs_resource must be an object with {key, amount}"
          );
        } else {
          if (!isString(cr.key) || !RESOURCE_GATE_KEYS.has(cr.key)) {
            addIssue(
              errors, storylet, `choices[${idx}].costs_resource.key`,
              `costs_resource.key must be one of: ${[...RESOURCE_GATE_KEYS].join(", ")}`
            );
          }
          if (typeof cr.amount !== "number" || cr.amount <= 0) {
            addIssue(
              errors, storylet, `choices[${idx}].costs_resource.amount`,
              "costs_resource.amount must be a positive number"
            );
          }
        }
      }

      if ((choice as any).check) {
        const check = (choice as any).check as Check;
        if (!check || typeof check !== "object") {
          addIssue(
            errors,
            storylet,
            `choices[${idx}].check`,
            "Check must be an object"
          );
        } else {
          if (!isString(check.id) || !check.id) {
            addIssue(
              errors,
              storylet,
              `choices[${idx}].check.id`,
              "Check id must be a string"
            );
          }
          if (typeof check.baseChance !== "number") {
            addIssue(
              errors,
              storylet,
              `choices[${idx}].check.baseChance`,
              "Check baseChance must be a number"
            );
          } else if (check.baseChance < 0 || check.baseChance > 1) {
            addIssue(
              errors,
              storylet,
              `choices[${idx}].check.baseChance`,
              "Check baseChance must be between 0 and 1"
            );
          }
          if (
            check.skillWeights &&
            (typeof check.skillWeights !== "object" ||
              Array.isArray(check.skillWeights))
          ) {
            addIssue(
              errors,
              storylet,
              `choices[${idx}].check.skillWeights`,
              "Check skillWeights must be an object"
            );
          }
          if (check.energyWeight !== undefined && typeof check.energyWeight !== "number") {
            addIssue(
              errors,
              storylet,
              `choices[${idx}].check.energyWeight`,
              "Check energyWeight must be a number"
            );
          }
          if (check.stressWeight !== undefined && typeof check.stressWeight !== "number") {
            addIssue(
              errors,
              storylet,
              `choices[${idx}].check.stressWeight`,
              "Check stressWeight must be a number"
            );
          }
          if (
            check.postureBonus &&
            (typeof check.postureBonus !== "object" ||
              Array.isArray(check.postureBonus))
          ) {
            addIssue(
              errors,
              storylet,
              `choices[${idx}].check.postureBonus`,
              "Check postureBonus must be an object"
            );
          }
        }
      }
    });
  }

  if (storylet.requirements && typeof storylet.requirements === "object") {
    const req = storylet.requirements as Record<string, unknown>;
    const minSeason = req.min_season_index;
    const maxSeason = req.max_season_index;
    if (minSeason !== undefined && typeof minSeason !== "number") {
      addIssue(
        errors,
        storylet,
        "requirements.min_season_index",
        "requirements.min_season_index must be a number"
      );
    }
    if (maxSeason !== undefined && typeof maxSeason !== "number") {
      addIssue(
        errors,
        storylet,
        "requirements.max_season_index",
        "requirements.max_season_index must be a number"
      );
    }
    if (
      typeof minSeason === "number" &&
      typeof maxSeason === "number" &&
      minSeason > maxSeason
    ) {
      addIssue(
        errors,
        storylet,
        "requirements.min_season_index",
        "requirements.min_season_index cannot exceed max_season_index"
      );
    }
    if (req.seasons_any !== undefined) {
      if (!Array.isArray(req.seasons_any)) {
        addIssue(
          errors,
          storylet,
          "requirements.seasons_any",
          "requirements.seasons_any must be an array of numbers"
        );
      } else if (req.seasons_any.some((v) => typeof v !== "number" || !Number.isInteger(v))) {
        addIssue(
          errors,
          storylet,
          "requirements.seasons_any",
          "requirements.seasons_any must be an array of integers"
        );
      }
    }
    if (req.trigger_phase !== undefined) {
      if (
        !isString(req.trigger_phase) &&
        !(
          Array.isArray(req.trigger_phase) &&
          req.trigger_phase.every((value) => isString(value))
        )
      ) {
        addIssue(
          errors,
          storylet,
          "requirements.trigger_phase",
          "requirements.trigger_phase must be a string or array of strings"
        );
      }
    }
    if (req.audience !== undefined) {
      if (!req.audience || typeof req.audience !== "object" || Array.isArray(req.audience)) {
        addIssue(errors, storylet, "requirements.audience", "Audience must be an object");
      } else {
        const audience = req.audience as Record<string, unknown>;
        if (
          audience.rollout_pct !== undefined &&
          (typeof audience.rollout_pct !== "number" ||
            audience.rollout_pct < 0 ||
            audience.rollout_pct > 100)
        ) {
          addIssue(
            errors,
            storylet,
            "requirements.audience.rollout_pct",
            "rollout_pct must be a number between 0 and 100"
          );
        }
        if (audience.allow_admin !== undefined && typeof audience.allow_admin !== "boolean") {
          addIssue(
            errors,
            storylet,
            "requirements.audience.allow_admin",
            "allow_admin must be a boolean"
          );
        }
        if (audience.experiment !== undefined) {
          if (!audience.experiment || typeof audience.experiment !== "object") {
            addIssue(
              errors,
              storylet,
              "requirements.audience.experiment",
              "experiment must be an object"
            );
          } else {
            const exp = audience.experiment as Record<string, unknown>;
            if (!isString(exp.id) || !exp.id) {
              addIssue(
                errors,
                storylet,
                "requirements.audience.experiment.id",
                "experiment.id must be a string"
              );
            }
            if (exp.variants_any !== undefined) {
              if (!Array.isArray(exp.variants_any)) {
                addIssue(
                  errors,
                  storylet,
                  "requirements.audience.experiment.variants_any",
                  "variants_any must be an array of strings"
                );
              } else if (
                exp.variants_any.some((v) => !isString(v))
              ) {
                addIssue(
                  errors,
                  storylet,
                  "requirements.audience.experiment.variants_any",
                  "variants_any must be an array of strings"
                );
              }
            }
          }
        }
      }
    }
    // ── resource gate requirements ────────────────────────────────────────────
    for (const key of [
      "requires_cash_min",
      "requires_knowledge_min",
      "requires_social_leverage_min",
      "requires_physical_resilience_min",
    ] as const) {
      if (req[key] !== undefined) {
        if (typeof req[key] !== "number" || (req[key] as number) < 0) {
          addIssue(
            errors,
            storylet,
            `requirements.${key}`,
            `requirements.${key} must be a non-negative number`
          );
        }
      }
    }

    // ── max_total_runs ───────────────────────────────────────────────────────
    if (req.max_total_runs !== undefined) {
      if (
        typeof req.max_total_runs !== "number" ||
        !Number.isInteger(req.max_total_runs) ||
        req.max_total_runs < 1
      ) {
        addIssue(
          errors,
          storylet,
          "requirements.max_total_runs",
          "max_total_runs must be a positive integer"
        );
      }
    }

    // ── requires_npc_met / requires_npc_not_met ──────────────────────────────
    for (const field of ["requires_npc_met", "requires_npc_not_met"] as const) {
      if (req[field] !== undefined) {
        if (!Array.isArray(req[field])) {
          addIssue(
            errors,
            storylet,
            `requirements.${field}`,
            `${field} must be an array of NPC id strings`
          );
        } else {
          (req[field] as unknown[]).forEach((v, i) => {
            if (typeof v !== "string" || !v.startsWith("npc_")) {
              addIssue(
                errors,
                storylet,
                `requirements.${field}[${i}]`,
                `${field} entries must be NPC id strings starting with "npc_"`
              );
            }
          });
        }
      }
    }

    for (const field of ["requires_storylets", "requires_any_storylets", "excludes_storylets"] as const) {
      if (req[field] !== undefined &&
          (!Array.isArray(req[field]) ||
            (req[field] as unknown[]).length === 0 ||
            (req[field] as unknown[]).some((key) => typeof key !== "string" || key.length === 0))) {
        addIssue(errors, storylet, `requirements.${field}`, `${field} must be a nonempty array of storylet keys`);
      }
      if (storylet.storylet_key && Array.isArray(req[field]) && req[field].includes(storylet.storylet_key)) {
        addIssue(errors, storylet, `requirements.${field}`, `${field} cannot refer to this storylet itself`);
      }
    }

    Object.keys(req).forEach((key) => {
      if (!KNOWN_REQUIREMENT_KEYS.has(key)) {
        addIssue(
          warnings,
          storylet,
          `requirements.${key}`,
          "Unknown requirements key"
        );
      }
    });
  }

  // ── NPC name-leak detection ────────────────────────────────────────────────
  // Warn if body text or choice labels reference an NPC by name before the
  // player could have met them. The correct fix is either:
  //   (a) add requires_npc_met so the storylet only shows after meeting them, or
  //   (b) use reaction_text_conditions in choices so the name is conditional.
  {
    const req = (storylet.requirements ?? {}) as Record<string, unknown>;
    const metNpcs = [
      ...(Array.isArray(req.requires_npc_met) ? (req.requires_npc_met as string[]) : []),
      ...(Array.isArray((storylet as any).introduces_npc) ? ((storylet as any).introduces_npc as string[]) : []),
    ];

    if (isString(storylet.body)) {
      for (const [pattern, npcId, displayName] of GUARDED_NPC_NAMES) {
        if (pattern.test(storylet.body) && !metNpcs.includes(npcId)) {
          addIssue(
            warnings,
            storylet,
            "body",
            `Body text mentions "${displayName}" but storylet lacks requires_npc_met: ["${npcId}"]. ` +
            `If intentional, add a reaction_text_conditions guard on each choice instead.`
          );
        }
      }
    }

    if (Array.isArray(storylet.choices)) {
      storylet.choices.forEach((choice: any, idx: number) => {
        if (!isString(choice?.label)) return;
        for (const [pattern, npcId, displayName] of GUARDED_NPC_NAMES) {
          if (pattern.test(choice.label) && !metNpcs.includes(npcId)) {
            addIssue(
              warnings,
              storylet,
              `choices[${idx}].label`,
              `Choice label mentions "${displayName}" but storylet lacks requires_npc_met: ["${npcId}"]. ` +
              `Choice labels are always visible — use a generic label or add the NPC gate.`
            );
          }
        }
      });
    }
  }

  return { errors, warnings };
}

const IDENTITY_TAGS = ["risk", "people", "achieve", "safety"];

/**
 * Project rules a new writer is most likely to miss. These are warnings so they never
 * block a save; the Studio turns each into a plain-language prompt with a fix.
 * Opt-in (not part of validateStoryletIssues) so legacy callers keep their exact output.
 */
export function authoringWarnings(storylet: Storylet): ValidationIssue[] {
  const warnings: ValidationIssue[] = [];
  if (!storylet || typeof storylet !== "object") return warnings;
  if (isString(storylet.body) && storylet.body.includes("(Example — replace")) {
    addIssue(warnings, storylet, "body", "Scene still contains example text");
  }
  if (!Array.isArray(storylet.choices)) return warnings;
  storylet.choices.forEach((choice, idx) => {
    if (!choice || typeof choice !== "object") return;
    const c = choice as unknown as Record<string, unknown>;
    if (c.precludes === undefined) {
      addIssue(warnings, storylet, `choices[${idx}].precludes`, "Choice does not say what it closes off (use an empty list for nothing)");
    }
    const tags = c.identity_tags;
    if (!Array.isArray(tags) || tags.length === 0) {
      addIssue(warnings, storylet, `choices[${idx}].identity_tags`, "Choice has no kind (risk, people, achieve or safety)");
    } else {
      const unknown = tags.filter((tag) => typeof tag !== "string" || !IDENTITY_TAGS.includes(tag));
      if (unknown.length) {
        addIssue(warnings, storylet, `choices[${idx}].identity_tags`, `Unknown kind of choice: ${unknown.join(", ")}. Use risk, people, achieve or safety`);
      }
    }
    const outcome = c.outcome as { text?: unknown } | undefined;
    const reacts = isString(c.reaction_text) && c.reaction_text.trim().length > 0;
    const outcomeText = outcome && isString(outcome.text) && outcome.text.trim().length > 0;
    if (!reacts && !outcomeText && !Array.isArray(c.outcomes) && !storylet.nodes) {
      addIssue(warnings, storylet, `choices[${idx}].reaction_text`, "Choice shows the player nothing after they pick it");
    }
  });
  return warnings;
}

export function validateArcDefinitions(storylets: Storylet[]) {
  void storylets;
  return [];
}
