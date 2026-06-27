import { DigestiveState, RecoveryState, PhysiologicalState } from '@nutrition-agent/shared'
import { getDb } from '../db/client'

const HOURS = (h: number) => h * 60 * 60 * 1000

export interface StateContext {
  digestive: DigestiveState
  recovery: RecoveryState
  hoursSinceLastMeal: number | null
  hoursSinceTraining: number | null
  isPostWorkoutWindow: boolean
  isInsulinWindow: boolean
  macrobudget: {
    protein_remaining_g: number
    carbs_remaining_g: number
    fat_remaining_g: number
    calories_remaining: number
  }
  flags: string[]   // human-readable list of active flags for system prompt injection
}

export function evaluateState(): StateContext {
  const db = getDb()
  const state = db.prepare('SELECT * FROM physiological_state WHERE id = ?').get('current') as PhysiologicalState
  const profile = db.prepare('SELECT * FROM user_profile WHERE id = ?').get('me') as { goal?: string; weight_kg?: number; age?: number } | undefined

  const now = Date.now()
  const flags: string[] = []

  // ── Hours since last meal ────────────────────────────────────────────────
  const hoursSinceLastMeal = state.last_meal_at
    ? (now - new Date(state.last_meal_at).getTime()) / HOURS(1)
    : null

  // ── Hours since training ─────────────────────────────────────────────────
  const hoursSinceTraining = state.last_training_at
    ? (now - new Date(state.last_training_at).getTime()) / HOURS(1)
    : null

  // ── Post-workout window (90 min) ─────────────────────────────────────────
  const isPostWorkoutWindow = hoursSinceTraining !== null && hoursSinceTraining <= 1.5
  if (isPostWorkoutWindow) flags.push('POST_WORKOUT_WINDOW: prioritize fast protein 30-40g, minimal fat')

  // ── Insulin window (2h since carb-heavy meal) ────────────────────────────
  const isInsulinWindow =
    hoursSinceLastMeal !== null &&
    hoursSinceLastMeal <= 2 &&
    (state.last_meal_carbs_g ?? 0) > 40
  if (isInsulinWindow) flags.push('INSULIN_WINDOW: no simple carbs, offer water/electrolytes if hunger reported')

  // ── Digestive state ──────────────────────────────────────────────────────
  let digestive: DigestiveState = 'stable'

  if (isPostWorkoutWindow) {
    digestive = 'post_workout'
  } else if (hoursSinceLastMeal === null || hoursSinceLastMeal > 5) {
    digestive = 'fasted'
    flags.push('FASTED: full meal with complete protein appropriate')
  } else if (hoursSinceLastMeal <= 2) {
    const lastCalories = ((state.last_meal_protein_g ?? 0) * 4) + ((state.last_meal_carbs_g ?? 0) * 4)
    const lastFat = (state.last_meal_protein_g ?? 0) // placeholder — fat stored separately in full impl
    if (lastCalories > 500 || lastFat > 20) {
      digestive = 'processing_heavy'
      flags.push('PROCESSING_HEAVY: avoid fruit, additional fat, or large meal for 2+ hours')
    } else {
      digestive = 'processing_light'
    }
  } else if (isInsulinWindow) {
    digestive = 'insulin_window'
  }

  // ── Recovery state ───────────────────────────────────────────────────────
  let recovery: RecoveryState = state.recovery_status ?? 'moderate'

  if (state.hrv_today !== null && state.hrv_today !== undefined) {
    // Simple threshold — Claude Code will refine with rolling 7-day avg
    if (state.hrv_today < 30) {
      recovery = 'low'
      flags.push('LOW_RECOVERY: reduce training intensity, increase carbs 10%, prioritize sleep')
    } else if (state.hrv_today > 60) {
      recovery = 'high'
    }
  }

  if ((state.sleep_hours_last ?? 7) < 6) {
    recovery = 'low'
    flags.push('POOR_SLEEP: cortisol elevated, prioritize protein and complex carbs, avoid high-intensity training')
  }

  // ── Macro budget remaining ───────────────────────────────────────────────
  const weight = profile?.weight_kg ?? 80
  const age = profile?.age ?? 35
  const proteinTarget = getProteinTarget(weight, age)
  const caloriesTarget = getCaloriesTarget(weight, profile?.goal)

  const macrobudget = {
    protein_remaining_g: Math.max(0, proteinTarget - (state.daily_protein_g ?? 0)),
    carbs_remaining_g: Math.max(0, (caloriesTarget * 0.35 / 4) - (state.daily_carbs_g ?? 0)),
    fat_remaining_g: Math.max(0, (caloriesTarget * 0.25 / 9) - (state.daily_fat_g ?? 0)),
    calories_remaining: Math.max(0, caloriesTarget - (state.daily_calories ?? 0))
  }

  if (macrobudget.protein_remaining_g < 20) {
    flags.push(`PROTEIN_TARGET_MET: ${proteinTarget}g reached — shift focus to carbs/fat balance`)
  } else {
    flags.push(`PROTEIN_PRIORITY: ${macrobudget.protein_remaining_g.toFixed(0)}g protein still needed today`)
  }

  return { digestive, recovery, hoursSinceLastMeal, hoursSinceTraining, isPostWorkoutWindow, isInsulinWindow, macrobudget, flags }
}

// ── Age-based protein targets (ISSN + Moore et al.) ─────────────────────────
function getProteinTarget(weight_kg: number, age: number): number {
  if (age < 30) return weight_kg * 2.0
  if (age < 40) return weight_kg * 2.2
  if (age < 50) return weight_kg * 2.4
  return weight_kg * 2.6   // 50+ anabolic resistance
}

function getCaloriesTarget(weight_kg: number, goal?: string): number {
  const bmr = weight_kg * 24  // rough estimate, Claude Code will refine with Mifflin-St Jeor
  switch (goal) {
    case 'cut': return bmr * 0.85
    case 'bulk': return bmr * 1.1
    default: return bmr  // recomposition / maintain / longevity at maintenance
  }
}
