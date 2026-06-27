# Nutrition Agent — Complete Technical Specification

> Build target: open-source MCP server, deployed via GitHub to a QNAP server using Claude Code.

---

## 1. Principles

- **Local-first**: user data never leaves their device (SQLite on their machine)
- **LLM-agnostic**: installs on Claude, ChatGPT, Gemini — any MCP-compatible client
- **Zero cloud cost at rest**: knowledge bundle served from CDN, only cloud features are paid
- **Research-backed**: physiological rules sourced from PubMed, ISSN, Compendium of Physical Activities
- **Built with Claude Code**: every file, commit, and deployment automated through Claude Code

---

## 2. Repository Structure

```
nutrition-agent/                         ← GitHub repo root
├── CLAUDE.md                            ← Claude Code instructions (see Section 9)
├── README.md
├── docker-compose.yml                   ← local development
├── docker-compose.prod.yml              ← QNAP production
├── .github/
│   └── workflows/
│       ├── ci.yml                       ← test on every PR
│       └── deploy.yml                   ← deploy to QNAP on push to main
│
├── packages/
│   ├── mcp-server/                      ← TypeScript — the personality layer
│   │   ├── src/
│   │   │   ├── index.ts                 ← MCP server entry point
│   │   │   ├── tools/                   ← MCP tool definitions
│   │   │   │   ├── log-meal.ts
│   │   │   │   ├── get-recommendation.ts
│   │   │   │   ├── log-training.ts
│   │   │   │   ├── get-daily-brief.ts
│   │   │   │   └── update-profile.ts
│   │   │   ├── state/
│   │   │   │   ├── machine.ts           ← physiological state machine
│   │   │   │   ├── digestion.ts         ← digestion state logic
│   │   │   │   └── budget.ts            ← daily macro budget tracker
│   │   │   ├── rules/
│   │   │   │   ├── engine.ts            ← rules evaluator
│   │   │   │   ├── protein.ts           ← age-based protein rules
│   │   │   │   ├── hormonal.ts          ← insulin/cortisol flags
│   │   │   │   └── recovery.ts          ← HRV/sleep rules
│   │   │   ├── db/
│   │   │   │   ├── client.ts            ← SQLite via better-sqlite3
│   │   │   │   └── migrations/
│   │   │   │       └── 001_init.sql
│   │   │   └── knowledge/
│   │   │       ├── client.ts            ← calls knowledge-service API
│   │   │       └── bundle.ts            ← fallback: local JSON bundle
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── Dockerfile
│   │
│   ├── knowledge-service/               ← Python — RAG + research layer
│   │   ├── src/
│   │   │   ├── main.py                  ← FastAPI entry point
│   │   │   ├── vector/
│   │   │   │   ├── chroma.py            ← ChromaDB wrapper
│   │   │   │   └── embeddings.py        ← sentence-transformers
│   │   │   ├── ingestion/
│   │   │   │   ├── pubmed.py            ← PubMed E-utilities pipeline
│   │   │   │   ├── compendium.py        ← MET database loader
│   │   │   │   └── issn.py              ← ISSN position stands parser
│   │   │   └── api/
│   │   │       ├── search.py            ← /search endpoint
│   │   │       └── met.py               ← /met/lookup endpoint
│   │   ├── requirements.txt
│   │   ├── scripts/
│   │   │   └── ingest.py                ← run quarterly to update bundle
│   │   └── Dockerfile
│   │
│   └── shared/                          ← shared TypeScript types
│       ├── src/
│       │   ├── types.ts                 ← UserProfile, PhysiologicalState, Meal
│       │   └── schemas.ts               ← Zod schemas
│       └── package.json
│
├── data/
│   ├── knowledge-bundle.json            ← static fallback (ships with MCP)
│   ├── compendium.csv                   ← MET database (one-time download)
│   └── protocols/
│       ├── recomposition.json
│       ├── cut.json
│       ├── bulk.json
│       └── longevity.json
│
└── turbo.json                           ← Turborepo build orchestration
```

---

## 3. Tech Stack

| Layer | Technology | Reason |
|-------|-----------|--------|
| MCP Server | TypeScript + official MCP SDK | Anthropic's official SDK, best MCP support |
| Build system | Turborepo | Monorepo orchestration, fast incremental builds |
| Schema validation | Zod | Required by MCP SDK, catches bad inputs early |
| Local DB | SQLite via `better-sqlite3` | Zero infra, runs on user device, fast |
| Knowledge Service | Python + FastAPI | Best ecosystem for NLP, embeddings, PubMed |
| Vector DB | ChromaDB | Open source, runs locally, no API cost |
| Embeddings | `sentence-transformers` (all-MiniLM-L6-v2) | Runs locally, good for medical abstracts |
| Containerization | Docker + Docker Compose | QNAP Container Station compatible |
| CI/CD | GitHub Actions | Free, SSH deploy to QNAP |
| CDN (knowledge updates) | Cloudflare R2 | Zero egress fees |

---

## 4. MCP Tool Schema

These are the 5 tools exposed to the LLM. Everything the AI can do goes through these.

### `log_meal`
```typescript
{
  name: "log_meal",
  description: "Log a meal. Call this when the user describes eating anything.",
  inputSchema: {
    food_description: string,      // free text: "2 eggs, avocado toast, black coffee"
    timestamp?: string,            // ISO8601, defaults to now
    meal_type?: "breakfast" | "lunch" | "dinner" | "snack" | "post_workout"
  }
}
// Returns: parsed macros, updated daily budget, digestion state
```

### `get_recommendation`
```typescript
{
  name: "get_recommendation",
  description: "Get a tactical recommendation based on current physiological state.",
  inputSchema: {
    context: "hungry" | "pre_workout" | "post_workout" | "low_energy" | "general",
    user_query?: string            // optional free text for semantic search
  }
}
// Returns: specific action, reasoning, macro targets, research citation
```

### `log_training`
```typescript
{
  name: "log_training",
  description: "Log a training session.",
  inputSchema: {
    type: "strength" | "cardio" | "hiit" | "mobility" | "sport",
    duration_minutes: number,
    intensity: "low" | "moderate" | "high",
    timestamp?: string
  }
}
// Returns: post-workout nutrition window, protein target, recovery state
```

### `get_daily_brief`
```typescript
{
  name: "get_daily_brief",
  description: "Get the morning brief. Call this at the start of each day.",
  inputSchema: {
    sleep_hours?: number,
    hrv?: number,                  // from wearable if available
    weight_kg?: number             // optional daily weigh-in
  }
}
// Returns: today's targets, training recommendation, macro priorities
```

### `update_profile`
```typescript
{
  name: "update_profile",
  description: "Update user goals, biometrics, or schedule.",
  inputSchema: {
    age?: number,
    weight_kg?: number,
    height_cm?: number,
    goal?: "recomposition" | "cut" | "bulk" | "maintain" | "longevity",
    training_days?: string[],      // ["monday", "wednesday", "friday"]
    sleep_window?: { start: string, end: string },
    dietary_restrictions?: string[]
  }
}
```

---

## 5. SQLite Schema (User Device)

```sql
-- 001_init.sql

CREATE TABLE user_profile (
  id TEXT PRIMARY KEY DEFAULT 'me',
  age INTEGER,
  weight_kg REAL,
  height_cm REAL,
  goal TEXT CHECK(goal IN ('recomposition','cut','bulk','maintain','longevity')),
  training_days TEXT,              -- JSON array
  sleep_start TEXT,                -- "22:30"
  sleep_end TEXT,                  -- "06:30"
  dietary_restrictions TEXT,       -- JSON array
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE meals (
  id TEXT PRIMARY KEY,
  description TEXT NOT NULL,
  protein_g REAL,
  carbs_g REAL,
  fat_g REAL,
  calories REAL,
  meal_type TEXT,
  logged_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE training_sessions (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  duration_minutes INTEGER,
  intensity TEXT,
  calories_burned REAL,
  logged_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE physiological_state (
  id TEXT PRIMARY KEY DEFAULT 'current',
  digestion_state TEXT,            -- 'processing_heavy_fat' | 'post_fast' | 'stable' etc
  last_meal_at TEXT,
  last_meal_protein_g REAL,
  last_meal_carbs_g REAL,
  last_training_at TEXT,
  last_training_type TEXT,
  daily_protein_g REAL DEFAULT 0,
  daily_carbs_g REAL DEFAULT 0,
  daily_fat_g REAL DEFAULT 0,
  daily_calories REAL DEFAULT 0,
  budget_reset_at TEXT,            -- resets at midnight
  hrv_today REAL,
  sleep_hours_last REAL,
  recovery_status TEXT             -- 'high' | 'moderate' | 'low'
);

CREATE TABLE daily_log (
  date TEXT PRIMARY KEY,           -- "2026-06-27"
  protein_g REAL,
  carbs_g REAL,
  fat_g REAL,
  calories REAL,
  training_done INTEGER DEFAULT 0,
  sleep_hours REAL,
  hrv REAL,
  weight_kg REAL,
  notes TEXT
);
```

---

## 6. Physiological State Machine

The state machine runs BEFORE every LLM response. It evaluates the current state and returns a context block injected into the system prompt.

```typescript
// packages/mcp-server/src/state/machine.ts

type DigestiveState =
  | 'fasted'              // >5h since last meal
  | 'stable'              // 3-5h, normal
  | 'processing_light'    // <3h, light meal (<400 kcal, low fat)
  | 'processing_heavy'    // <3h, heavy meal (>500 kcal or >20g fat)
  | 'insulin_window'      // <2h since simple carbs
  | 'post_workout'        // <90min since training

type RecoveryState =
  | 'high'                // HRV above 7-day avg, sleep >7.5h
  | 'moderate'            // within normal range
  | 'low'                 // HRV below avg or sleep <6h

// Rules evaluated in priority order:
// 1. Recovery state (overrides everything if 'low')
// 2. Post-workout window (protein priority)
// 3. Insulin window (no simple carbs)
// 4. Processing heavy (no additional fat, no fruit)
// 5. Macro budget remaining
// 6. Protocol rules (age-based protein threshold, goal-specific)
```

---

## 7. Knowledge Layer (Age × Goal Matrix)

Excerpt from `data/knowledge-bundle.json` — this ships with the MCP:

```json
{
  "protein_rules": {
    "by_age": {
      "20-30": { "min_daily_g_per_kg": 1.6, "max_daily_g_per_kg": 2.2, "min_per_meal_g": 20, "leucine_threshold_g": 2.5 },
      "30-40": { "min_daily_g_per_kg": 1.8, "max_daily_g_per_kg": 2.3, "min_per_meal_g": 25, "leucine_threshold_g": 3.0 },
      "40-50": { "min_daily_g_per_kg": 2.0, "max_daily_g_per_kg": 2.5, "min_per_meal_g": 35, "leucine_threshold_g": 3.5 },
      "50+":   { "min_daily_g_per_kg": 2.2, "max_daily_g_per_kg": 2.7, "min_per_meal_g": 40, "leucine_threshold_g": 4.0 }
    },
    "source": "ISSN Position Stand 2023 + Moore et al. + Cuthbertson et al."
  },
  "digestion_rules": {
    "insulin_window_hours": 2,
    "heavy_meal_threshold_kcal": 500,
    "heavy_fat_threshold_g": 20,
    "post_workout_window_hours": 1.5
  },
  "recovery_rules": {
    "low_hrv_protocol": "reduce_intensity + increase_carbs_10pct + prioritize_sleep",
    "low_sleep_threshold_hours": 6,
    "optimal_sleep_hours": 7.5
  }
}
```

---

## 8. Docker Compose

### `docker-compose.prod.yml` (QNAP)

```yaml
version: '3.9'

services:
  mcp-server:
    image: ghcr.io/${GITHUB_USERNAME}/nutrition-agent-mcp:latest
    container_name: nutrition-mcp
    restart: unless-stopped
    ports:
      - "3456:3456"
    volumes:
      - /share/nutrition-agent/data:/app/data   # QNAP shared folder
    environment:
      - NODE_ENV=production
      - KNOWLEDGE_SERVICE_URL=http://knowledge-service:8000
      - DB_PATH=/app/data/nutrition.db
    depends_on:
      - knowledge-service

  knowledge-service:
    image: ghcr.io/${GITHUB_USERNAME}/nutrition-agent-knowledge:latest
    container_name: nutrition-knowledge
    restart: unless-stopped
    ports:
      - "8000:8000"
    volumes:
      - /share/nutrition-agent/chroma:/app/chroma
      - /share/nutrition-agent/data:/app/data
    environment:
      - CHROMA_PATH=/app/chroma
      - DATA_PATH=/app/data
```

---

## 9. GitHub Actions CI/CD

### `.github/workflows/deploy.yml`

```yaml
name: Deploy to QNAP

on:
  push:
    branches: [main]

jobs:
  build-and-push:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Log in to GitHub Container Registry
        uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - name: Build and push MCP server
        uses: docker/build-push-action@v5
        with:
          context: packages/mcp-server
          push: true
          tags: ghcr.io/${{ github.repository_owner }}/nutrition-agent-mcp:latest

      - name: Build and push Knowledge service
        uses: docker/build-push-action@v5
        with:
          context: packages/knowledge-service
          push: true
          tags: ghcr.io/${{ github.repository_owner }}/nutrition-agent-knowledge:latest

  deploy-to-qnap:
    needs: build-and-push
    runs-on: ubuntu-latest
    steps:
      - name: Deploy via SSH to QNAP
        uses: appleboy/ssh-action@v1
        with:
          host: ${{ secrets.QNAP_HOST }}
          username: ${{ secrets.QNAP_USER }}
          key: ${{ secrets.QNAP_SSH_KEY }}
          script: |
            cd /share/nutrition-agent
            docker-compose -f docker-compose.prod.yml pull
            docker-compose -f docker-compose.prod.yml up -d
            docker system prune -f
```

### Required GitHub Secrets
```
QNAP_HOST        → your QNAP local IP or DDNS hostname
QNAP_USER        → SSH username (admin or dedicated deploy user)
QNAP_SSH_KEY     → private SSH key (generate with ssh-keygen, add public key to QNAP)
```

### QNAP one-time setup
```bash
# On QNAP via SSH:
mkdir -p /share/nutrition-agent/data
mkdir -p /share/nutrition-agent/chroma
# Enable SSH in QNAP Control Panel → Telnet/SSH
# Add your deploy public key to ~/.ssh/authorized_keys
```

---

## 10. CLAUDE.md (Claude Code Instructions)

```markdown
# Nutrition Agent — Claude Code Instructions

## Project Overview
Open-source MCP nutrition agent. Monorepo with TypeScript MCP server and Python knowledge service.
Deployed via GitHub Actions to QNAP Container Station.

## Commands

### Development
- `npm run dev` — start MCP server locally (port 3456)
- `npm run dev:knowledge` — start knowledge service locally (port 8000)
- `npm run build` — build all packages via Turborepo
- `npm run test` — run all tests
- `npm run lint` — lint all packages

### Database
- `npm run db:migrate` — run SQLite migrations
- `npm run db:reset` — reset local DB (development only)

### Knowledge Bundle
- `python scripts/ingest.py` — rebuild knowledge bundle from PubMed + Compendium
- `python scripts/upload-bundle.py` — push updated bundle to Cloudflare R2

## Key Rules for Claude Code

### State machine is the gatekeeper
Never bypass the physiological state machine. Every recommendation must go through
`packages/mcp-server/src/state/machine.ts` before reaching the LLM.

### Priority order (never change this):
1. Recovery state (low recovery = override everything)
2. Post-workout window
3. Insulin window
4. Digestion state
5. Macro budget
6. Protocol rules

### Research citations required
Every rule in `data/knowledge-bundle.json` must have a `source` field with
the study or position stand it comes from. Never add a rule without a source.

### No data leaves the device
The SQLite database is always local. Never add code that sends meal logs,
weight, or biometric data to an external server. The knowledge-service receives
only anonymous queries (food names, MET lookups), never user-specific data.

### TypeScript strict mode
All MCP server code uses `strict: true`. No `any` types. Use Zod for all
input validation on MCP tool handlers.

### Docker first
All new services must have a Dockerfile. Test with `docker-compose up` before pushing.

## Architecture Decisions (do not change without discussion)
- SQLite over PostgreSQL: user data stays local, zero hosting cost
- ChromaDB over Pinecone/Weaviate: runs locally, no API cost
- FastAPI over Node for knowledge service: better Python ML ecosystem
- Turborepo over Nx: simpler config for this monorepo size
- better-sqlite3 over Prisma: synchronous API fits MCP server's request pattern

## File Ownership
- `packages/mcp-server/src/state/` — core logic, change carefully
- `packages/mcp-server/src/rules/` — nutrition rules, always cite research
- `data/knowledge-bundle.json` — always add source field to new entries
- `.github/workflows/` — do not modify without testing deploy locally first

## Working Style
Build in the order defined in Section 11. Complete and test each step before
moving to the next. After each step, confirm what was built and what comes next.
Do not skip steps or combine them. If something fails, fix it before continuing.
```

---

## 11. Build Order for Claude Code

Hand these to Claude Code in this exact sequence:

1. **Init monorepo**: `turbo init`, configure `turbo.json`, create `packages/` structure
2. **Shared types**: build `packages/shared` with all TypeScript types and Zod schemas
3. **SQLite schema**: write and test all migrations in `packages/mcp-server/src/db/`
4. **State machine**: implement `packages/mcp-server/src/state/machine.ts`
5. **Rules engine**: implement `packages/mcp-server/src/rules/`
6. **MCP tools**: implement all 5 tools in `packages/mcp-server/src/tools/`
7. **MCP server entry**: wire everything in `packages/mcp-server/src/index.ts`
8. **Knowledge bundle**: populate `data/knowledge-bundle.json` with first protocol (recomposition)
9. **Knowledge service**: FastAPI + ChromaDB + PubMed ingestion pipeline
10. **Dockerfiles**: containerize both services
11. **Docker Compose**: local dev + QNAP prod configs
12. **GitHub Actions**: CI test pipeline, then deploy pipeline
13. **QNAP setup**: one-time server configuration

---

## 12. Exact Prompts to Type in Claude Code

Open Claude Code in your project folder. Type these prompts **one at a time**.
Wait for Claude Code to finish and confirm before typing the next one.

---

### Before you start — do this once in your terminal:
```bash
# 1. Create the GitHub repo (do this on github.com first, then:)
git clone https://github.com/YOUR_USERNAME/nutrition-agent.git
cd nutrition-agent

# 2. Copy this spec file into the repo as CLAUDE.md
cp /path/to/nutrition-agent-spec.md CLAUDE.md

# 3. Open Claude Code
claude
```

---

### Prompt 1 — Read the spec and set up the monorepo
```
Read CLAUDE.md fully. Then initialize a Turborepo monorepo with the exact 
folder structure defined in Section 2. Create all the folders and placeholder 
files. Do not write any logic yet — just the structure. Show me the folder 
tree when done.
```

---

### Prompt 2 — Shared types
```
Build packages/shared. Create all TypeScript types and Zod schemas needed 
across the project: UserProfile, PhysiologicalState, Meal, TrainingSession, 
DigestiveState, RecoveryState, and all MCP tool input/output types from 
Section 4. Export everything from an index.ts. Run tsc to confirm no errors.
```

---

### Prompt 3 — Database
```
Create the SQLite database setup in packages/mcp-server/src/db/. 
Write the migration file 001_init.sql using the exact schema from Section 5. 
Write client.ts using better-sqlite3 that runs migrations on startup. 
Run the migration and confirm all tables are created correctly.
```

---

### Prompt 4 — State machine
```
Implement the physiological state machine in packages/mcp-server/src/state/. 
Use the logic from Section 6: DigestiveState, RecoveryState, and the priority 
order. The machine reads from the SQLite physiological_state table and returns 
a context object. Write a unit test that covers at least 3 state transitions. 
Run the tests and confirm they pass.
```

---

### Prompt 5 — Rules engine
```
Implement the rules engine in packages/mcp-server/src/rules/. 
It must load data/knowledge-bundle.json and apply rules in this priority order: 
recovery → post_workout → insulin_window → digestion → macro_budget → protocol. 
Start with protein.ts using the age-based rules from Section 7. 
Add a unit test. Run and confirm.
```

---

### Prompt 6 — Knowledge bundle
```
Create data/knowledge-bundle.json with the full content from Section 7. 
Add the recomposition protocol to data/protocols/recomposition.json with 
macro targets, training recommendations, and research sources. Every rule 
must have a source field. Validate the JSON is well-formed.
```

---

### Prompt 7 — MCP tools
```
Implement all 5 MCP tools from Section 4 in packages/mcp-server/src/tools/: 
log_meal, get_recommendation, log_training, get_daily_brief, update_profile. 
Each tool must: validate input with Zod, call the state machine first, 
apply the rules engine, write to SQLite, and return a structured response. 
Use the official MCP SDK.
```

---

### Prompt 8 — MCP server entry point
```
Wire everything together in packages/mcp-server/src/index.ts. 
The server must: initialize SQLite on startup, register all 5 tools, 
expose them via stdio transport (standard MCP pattern). 
Run it locally and confirm it starts without errors.
```

---

### Prompt 9 — Knowledge service
```
Build packages/knowledge-service in Python. Create a FastAPI app with two 
endpoints: POST /search (semantic search over ChromaDB) and GET /met/lookup 
(look up MET value by activity name from the Compendium CSV). 
Set up ChromaDB locally. Write scripts/ingest.py that loads the Compendium CSV 
into ChromaDB. Run ingest.py and confirm the /met/lookup endpoint returns 
correct values.
```

---

### Prompt 10 — Dockerfiles
```
Write Dockerfiles for both services. packages/mcp-server/Dockerfile should 
use node:20-alpine, build the TypeScript, and run the compiled output. 
packages/knowledge-service/Dockerfile should use python:3.11-slim and install 
from requirements.txt. Build both images locally with docker build and confirm 
they start without errors.
```

---

### Prompt 11 — Docker Compose
```
Write docker-compose.yml for local development and docker-compose.prod.yml 
for QNAP using the exact config from Section 8. Run docker-compose up locally 
and confirm both services start, can reach each other, and the MCP server 
responds correctly.
```

---

### Prompt 12 — GitHub Actions
```
Write .github/workflows/ci.yml that runs tests on every PR. 
Write .github/workflows/deploy.yml using the exact config from Section 9 
that builds both Docker images, pushes to GitHub Container Registry, 
then SSHes into QNAP and runs docker-compose pull && up. 
Commit and push to main. Confirm the Actions run green.
```

---

### Prompt 13 — Connect to Claude Desktop
```
Write the Claude Desktop config entry that connects to this MCP server 
running locally on port 3456. Show me exactly what to add to 
~/Library/Application Support/Claude/claude_desktop_config.json. 
Then test by asking Claude Desktop "what should I eat right now?" 
and confirm the MCP tools are called.
```

---

### After all prompts complete — final check
```
Run the full test suite. Build all Docker images. Confirm the state machine, 
rules engine, and all 5 MCP tools work end to end. Show me a summary of 
what was built, what tests pass, and what the next features to add should be.
```
