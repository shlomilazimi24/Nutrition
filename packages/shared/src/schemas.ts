import { z } from 'zod'

// MCP Tool Input Schemas

export const LogMealSchema = z.object({
  food_description: z.string().min(1, 'Food description is required'),
  timestamp: z.string().datetime().optional(),
  meal_type: z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'post_workout']).optional()
})

export const GetRecommendationSchema = z.object({
  context: z.enum(['hungry', 'pre_workout', 'post_workout', 'low_energy', 'general']),
  user_query: z.string().optional()
})

export const LogTrainingSchema = z.object({
  type: z.enum(['strength', 'cardio', 'hiit', 'mobility', 'sport']),
  duration_minutes: z.number().int().positive(),
  intensity: z.enum(['low', 'moderate', 'high']),
  timestamp: z.string().datetime().optional()
})

export const GetDailyBriefSchema = z.object({
  sleep_hours: z.number().min(0).max(24).optional(),
  hrv: z.number().positive().optional(),
  weight_kg: z.number().positive().optional()
})

export const UpdateProfileSchema = z.object({
  age: z.number().int().min(10).max(120).optional(),
  weight_kg: z.number().positive().optional(),
  height_cm: z.number().positive().optional(),
  goal: z.enum(['recomposition', 'cut', 'bulk', 'maintain', 'longevity']).optional(),
  training_days: z.array(z.enum(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'])).optional(),
  sleep_window: z.object({ start: z.string(), end: z.string() }).optional(),
  dietary_restrictions: z.array(z.string()).optional()
})

// Inferred types
export type LogMealInput = z.infer<typeof LogMealSchema>
export type GetRecommendationInput = z.infer<typeof GetRecommendationSchema>
export type LogTrainingInput = z.infer<typeof LogTrainingSchema>
export type GetDailyBriefInput = z.infer<typeof GetDailyBriefSchema>
export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>
