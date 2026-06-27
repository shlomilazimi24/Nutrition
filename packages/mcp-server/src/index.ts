import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  LogMealSchema,
  GetRecommendationSchema,
  LogTrainingSchema,
  GetDailyBriefSchema,
  UpdateProfileSchema
} from '@nutrition-agent/shared'
import { getDb } from './db/client'
import { evaluateState } from './state/machine'

const server = new McpServer({
  name: 'nutrition-agent',
  version: '0.1.0'
})

// ── Initialize DB on startup ─────────────────────────────────────────────────
getDb()

// ── Tool: log_meal ───────────────────────────────────────────────────────────
server.tool(
  'log_meal',
  'Log a meal. Call this when the user describes eating anything.',
  LogMealSchema.shape,
  async (input) => {
    const state = evaluateState()
    const db = getDb()
    const id = crypto.randomUUID()
    const now = input.timestamp ?? new Date().toISOString()

    // TODO (Prompt 7): call knowledge-service to parse food_description into macros
    // Placeholder values until knowledge-service is wired
    const parsed = { protein_g: 0, carbs_g: 0, fat_g: 0, calories: 0 }

    db.prepare(`
      INSERT INTO meals (id, description, protein_g, carbs_g, fat_g, calories, meal_type, logged_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, input.food_description, parsed.protein_g, parsed.carbs_g, parsed.fat_g, parsed.calories, input.meal_type ?? null, now)

    // Update physiological state
    db.prepare(`
      UPDATE physiological_state SET
        last_meal_at = ?,
        last_meal_protein_g = ?,
        last_meal_carbs_g = ?,
        daily_protein_g = daily_protein_g + ?,
        daily_carbs_g = daily_carbs_g + ?,
        daily_fat_g = daily_fat_g + ?,
        daily_calories = daily_calories + ?
      WHERE id = 'current'
    `).run(now, parsed.protein_g, parsed.carbs_g, parsed.protein_g, parsed.carbs_g, parsed.fat_g, parsed.calories)

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          logged: true,
          meal_id: id,
          state_flags: state.flags,
          budget_remaining: state.macrobudget
        })
      }]
    }
  }
)

// ── Tool: get_recommendation ─────────────────────────────────────────────────
server.tool(
  'get_recommendation',
  'Get a tactical recommendation based on current physiological state.',
  GetRecommendationSchema.shape,
  async (input) => {
    const state = evaluateState()

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          context: input.context,
          physiological_flags: state.flags,
          digestive_state: state.digestive,
          recovery_state: state.recovery,
          macro_budget: state.macrobudget,
          hours_since_last_meal: state.hoursSinceLastMeal,
          hours_since_training: state.hoursSinceTraining,
          instruction: 'Use the physiological_flags and state to generate a precise, tactical recommendation. Cite the relevant rule from each flag. Be direct — 2-3 sentences max.'
        })
      }]
    }
  }
)

// ── Tool: log_training ───────────────────────────────────────────────────────
server.tool(
  'log_training',
  'Log a training session.',
  LogTrainingSchema.shape,
  async (input) => {
    const db = getDb()
    const id = crypto.randomUUID()
    const now = input.timestamp ?? new Date().toISOString()

    db.prepare(`
      INSERT INTO training_sessions (id, type, duration_minutes, intensity, logged_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, input.type, input.duration_minutes, input.intensity, now)

    db.prepare(`
      UPDATE physiological_state SET
        last_training_at = ?,
        last_training_type = ?
      WHERE id = 'current'
    `).run(now, input.type)

    const state = evaluateState()

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          logged: true,
          session_id: id,
          post_workout_window_active: state.isPostWorkoutWindow,
          state_flags: state.flags
        })
      }]
    }
  }
)

// ── Tool: get_daily_brief ────────────────────────────────────────────────────
server.tool(
  'get_daily_brief',
  'Get the morning brief. Call this at the start of each day.',
  GetDailyBriefSchema.shape,
  async (input) => {
    const db = getDb()

    // Update today's biometrics if provided
    if (input.hrv !== undefined || input.sleep_hours !== undefined || input.weight_kg !== undefined) {
      db.prepare(`
        UPDATE physiological_state SET
          hrv_today = COALESCE(?, hrv_today),
          sleep_hours_last = COALESCE(?, sleep_hours_last)
        WHERE id = 'current'
      `).run(input.hrv ?? null, input.sleep_hours ?? null)

      if (input.weight_kg) {
        const today = new Date().toISOString().split('T')[0]
        db.prepare(`
          INSERT INTO daily_log (date, weight_kg) VALUES (?, ?)
          ON CONFLICT(date) DO UPDATE SET weight_kg = excluded.weight_kg
        `).run(today, input.weight_kg)
      }
    }

    const state = evaluateState()

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          recovery_status: state.recovery,
          physiological_flags: state.flags,
          macro_targets: state.macrobudget,
          instruction: 'Generate a tactical morning brief. Lead with recovery status. State today\'s protein target first. Give one specific priority action for the day. Be direct — under 4 sentences.'
        })
      }]
    }
  }
)

// ── Tool: update_profile ─────────────────────────────────────────────────────
server.tool(
  'update_profile',
  'Update user goals, biometrics, or schedule.',
  UpdateProfileSchema.shape,
  async (input) => {
    const db = getDb()

    const fields: string[] = []
    const values: (string | number | null)[] = []

    if (input.age !== undefined) { fields.push('age = ?'); values.push(input.age) }
    if (input.weight_kg !== undefined) { fields.push('weight_kg = ?'); values.push(input.weight_kg) }
    if (input.height_cm !== undefined) { fields.push('height_cm = ?'); values.push(input.height_cm) }
    if (input.goal !== undefined) { fields.push('goal = ?'); values.push(input.goal) }
    if (input.training_days !== undefined) { fields.push('training_days = ?'); values.push(JSON.stringify(input.training_days)) }
    if (input.sleep_window !== undefined) {
      fields.push('sleep_start = ?', 'sleep_end = ?')
      values.push(input.sleep_window.start, input.sleep_window.end)
    }
    if (input.dietary_restrictions !== undefined) { fields.push('dietary_restrictions = ?'); values.push(JSON.stringify(input.dietary_restrictions)) }

    if (fields.length > 0) {
      fields.push('updated_at = ?')
      values.push(new Date().toISOString())
      db.prepare(`
        INSERT INTO user_profile (id) VALUES ('me')
        ON CONFLICT(id) DO UPDATE SET ${fields.join(', ')}
      `).run(...values)
    }

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({ updated: true, fields_changed: fields.length })
      }]
    }
  }
)

// ── Start server ─────────────────────────────────────────────────────────────
async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error('Nutrition Agent MCP server running on stdio')
}

main().catch(console.error)
