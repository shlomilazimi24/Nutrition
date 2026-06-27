// Core domain types for the Nutrition Agent

export type Goal =
  | 'recomposition'
  | 'cut'
  | 'bulk'
  | 'maintain'
  | 'longevity'

export type MealType =
  | 'breakfast'
  | 'lunch'
  | 'dinner'
  | 'snack'
  | 'post_workout'

export type TrainingType =
  | 'strength'
  | 'cardio'
  | 'hiit'
  | 'mobility'
  | 'sport'

export type Intensity = 'low' | 'moderate' | 'high'

export type DigestiveState =
  | 'fasted'             // >5h since last meal
  | 'stable'             // 3–5h, normal
  | 'processing_light'   // <3h, light meal (<400 kcal, low fat)
  | 'processing_heavy'   // <3h, heavy meal (>500 kcal or >20g fat)
  | 'insulin_window'     // <2h since simple carbs
  | 'post_workout'       // <90min since training

export type RecoveryState = 'high' | 'moderate' | 'low'

export interface UserProfile {
  id: string
  age?: number
  weight_kg?: number
  height_cm?: number
  goal?: Goal
  training_days?: string[]
  sleep_start?: string   // "22:30"
  sleep_end?: string     // "06:30"
  dietary_restrictions?: string[]
  created_at: string
  updated_at: string
}

export interface Meal {
  id: string
  description: string
  protein_g?: number
  carbs_g?: number
  fat_g?: number
  calories?: number
  meal_type?: MealType
  logged_at: string
}

export interface TrainingSession {
  id: string
  type: TrainingType
  duration_minutes: number
  intensity: Intensity
  calories_burned?: number
  logged_at: string
}

export interface PhysiologicalState {
  id: string
  digestion_state?: DigestiveState
  last_meal_at?: string
  last_meal_protein_g?: number
  last_meal_carbs_g?: number
  last_training_at?: string
  last_training_type?: TrainingType
  daily_protein_g: number
  daily_carbs_g: number
  daily_fat_g: number
  daily_calories: number
  budget_reset_at?: string
  hrv_today?: number
  sleep_hours_last?: number
  recovery_status?: RecoveryState
}

export interface MacroBudget {
  protein_target_g: number
  carbs_target_g: number
  fat_target_g: number
  calories_target: number
  protein_remaining_g: number
  carbs_remaining_g: number
  fat_remaining_g: number
  calories_remaining: number
}

export interface Recommendation {
  action: string
  reasoning: string
  macro_focus?: string
  foods_suggested?: string[]
  foods_avoid?: string[]
  source?: string
}

export interface DailyBrief {
  recovery_status: RecoveryState
  training_recommended: boolean
  training_intensity?: Intensity
  protein_target_g: number
  carbs_target_g: number
  fat_target_g: number
  calories_target: number
  priority_message: string
  notes?: string[]
}
