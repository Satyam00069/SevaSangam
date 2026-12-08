# AURA.FIT

**Move better. Get stronger. Know your form.**

AURA.FIT is a desktop-first AI fitness coaching web application that uses on-device browser computer vision (MediaPipe Tasks Vision Pose Landmarker) to count valid repetitions, evaluate movement quality rep-by-rep, and deliver explainable form scores and corrective coaching cues.

---

## Core Capabilities

- **On-Device Pose Estimation:** Runs `@mediapipe/tasks-vision` `PoseLandmarker` in `VIDEO` mode entirely inside the browser via WebAssembly/GPU (with automatic CPU fallback). Raw webcam video is never recorded, stored, or uploaded.
- **Biomechanical Movement Analysis:** Separates pose landmark detection from movement analysis:
  - Exponential moving average (EMA) landmark smoothing (`src/engine/smoothing.ts`)
  - Confidence & framing gating (`src/engine/confidence.ts`) — never scores reps on occluded or unreliable landmarks
  - Reusable 2D/3D joint angle & tilt calculators (`src/engine/geometry.ts`)
  - Phase state machine (`idle → starting → descending → bottom → ascending → completed`) with hysteresis, minimum phase durations, debouncing, pause compensation, and incomplete-rep filtering (`src/engine/repStateMachine.ts`)
- **Supported AI Exercises:**
  - **Bodyweight Squats** (Depth 25%, Knee Alignment 25%, Torso Control 20%, Tempo 15%, Range of Motion 15%)
  - **Push-ups** (Body Alignment 25%, Depth 25%, Elbow Control 20%, Lockout Extension 15%, Tempo 15%)
  - **Dumbbell Bicep Curls** (Elbow Stability 30%, Range of Motion 30%, Torso Control 25%, Tempo 15%)
  - *Overhead Shoulder Press & Forward/Split Lunges* are clearly marked **Coming Soon** until calibrated and verified.
- **Explainable Reporting & Analytics:** Rep-weighted session averages, rep-by-rep score timelines, component breakdowns, session comparison, and longitudinal Recharts analytics backed by Supabase PostgreSQL.

> **Disclaimer:** Form scores reflect calibrated prototype heuristics for movement quality and consistency. They are not clinically validated standards, medical assessments, or injury-risk diagnoses.

---

## Project Architecture

```text
src/
├── components/   # AppShell, ProtectedRoute, ScoreRing, MetricCard, EmptyState
├── config/       # Exercise definitions, scoring weights/thresholds, MediaPipe & env config
├── engine/       # PoseLandmarkerService, geometry utilities, smoothing, confidence, RepStateMachine
├── exercises/    # SquatAnalyzer, PushupAnalyzer, BicepCurlAnalyzer & scoring functions
├── hooks/        # useAuth, useCamera, usePoseCoach, useWorkoutHistory
├── lib/          # Supabase client, Zod validation, rep-weighted metrics, local preferences
├── pages/        # Dashboard, WorkoutLibrary, LiveCoach, WorkoutReport, Analytics, Settings, Login
├── services/     # authService, workoutService (Supabase CRUD, retry, duplicate prevention)
└── types/        # Pose, Exercise, Workout, and Supabase Database TypeScript definitions
supabase/
├── migrations/   # PostgreSQL schema, triggers, indexes, and Row Level Security policies
└── seed.sql      # Initial exercise_library catalog definitions
```

---

## Setup & Installation

### 1. Prerequisites

- Node.js 20+ and npm 10+
- A modern desktop browser (Chrome, Edge, or Firefox) with a webcam
- A [Supabase](https://supabase.com/) project (optional for local preview; required for cloud auth & PostgreSQL persistence)

### 2. Install Dependencies

```bash
npm install
```

> The `postinstall` script automatically copies `@mediapipe/tasks-vision` WASM runtime files into `public/wasm/` so pose inference loads locally without third-party WASM CDN errors.

### 3. Configure Supabase & Environment Variables

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Fill in your Supabase **Project URL** and **anon/public key** (never place a `service_role` key in frontend code):
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```
3. Apply the database schema and seed data in your Supabase SQL Editor (or via Supabase CLI):
   - Run `supabase/migrations/202612080001_initial_schema.sql`
   - Run `supabase/seed.sql`

### 4. Run Locally

```bash
npm run dev
```

Open `http://localhost:5173` (webcam access requires `localhost` or `https://`).

### 5. Run Tests & Production Build

```bash
npm run typecheck
npm run test:run
npm run build
```

---

## Manual Webcam Testing Guide

1. **Authentication & Dashboard:**
   - Sign up or sign in at `/login` (or use Local Browser Mode if `.env` is unset).
   - Confirm the Dashboard displays `0` metrics and onboarding guidance with no fabricated data.
2. **Exercise Selection:**
   - Open **Workout Library** (`/library`) and verify Squats, Push-ups, and Bicep Curls show **AI Supported**, while Shoulder Press and Lunges show **Coming Soon**.
   - Click **Start Coaching** on **Bodyweight Squats**.
3. **Camera Permission & Framing Check:**
   - Click **Enable Camera & Check Framing** and grant browser camera permission.
   - Test camera switching (if multiple cameras are connected), **Mirror**, and **Skeleton** toggles.
   - Step back 6–8 feet so head, shoulders, hips, knees, and ankles fit inside the frame until the badge reads **Tracking Locked**.
   - Test occlusion: cover your knees or step partially out of frame and verify the warning banner pauses rep scoring.
4. **Live Coaching & Rep Scoring:**
   - Click **Start Set 1** and perform 3–5 controlled squats.
   - Perform one shallow half-squat and verify it is **not** counted as a valid rep and shows an incomplete-movement cue.
   - Test **Pause**, **Resume**, and **Next Set** (verify rest timer increments while paused/resting).
5. **Report, Persistence & Analytics:**
   - Click **End Workout & View Report**.
   - Inspect the rep-by-rep score timeline and click individual rep pills to read component breakdowns.
   - Click **Save Workout** (verify no duplicate is created on repeat clicks) and navigate to **Progress Analytics** (`/analytics`) to verify the saved session appears in charts and personal bests.

---

## Deployment

AURA.FIT builds to a static SPA bundle (`dist/`) and can be deployed to Vercel, Netlify, or Cloudflare Pages:

1. Build command: `npm run build`
2. Output directory: `dist`
3. Set environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in your hosting provider.
4. Ensure SPA fallback routing rewrites all paths to `/index.html` and serves over **HTTPS** (required by `navigator.mediaDevices.getUserMedia`).
