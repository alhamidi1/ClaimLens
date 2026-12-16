# ClaimLens Web Dashboard

Next.js App Router (TypeScript + Tailwind CSS v4) web dashboard & cloud inference gateway for **ClaimLens**.

## Key Features

- `/` — Landing showcase (Zero-Hardware SMB SaaS, 6 CarDD damage classes, Human-in-the-Loop pipeline) + Google OAuth and Email/Password authentication via Supabase Auth.
- `/dashboard` — Live fleet KPIs from Supabase, Recharts damage class & review status charts, and Quick AI Damage Inspector (upload -> `POST /api/inspect` -> SVG bounding boxes -> save to Supabase Storage + DB).
- `/inspections` — Human-in-the-Loop Review Queue with status filters (`all`, `pending_review`, `approved`, `disputed`), Check-In/Out filter, and plate search.
- `/inspections/[id]` — Inspection Detail & Review Workbench with SVG bounding box overlay, automatic side-by-side Check-In vs. Check-Out comparison for the same vehicle, per-detection Verify/Reject + override notes, Manager Approve/Dispute sign-off, and server-side Gemini 2.5 Flash audit report generation (`POST /api/reports/generate`).
- `/vehicles` — Fleet registry displaying seeded Indonesian rental vehicles + Add Vehicle modal.
- `POST /api/inspect` — Forwards multipart/base64 image to `ML_SERVICE_URL/predict` when configured and reachable; falls back gracefully to structured Gemini 2.5 Flash Vision detection returning `{ model_version, inference_mode, inference_latency_ms, image_width, image_height, detection_count, detections }`.
- `POST /api/reports/generate` — Server-side Gemini 2.5 Flash summary generator using `GEMINI_API_KEY`.

## Local Development

```bash
cp .env.example .env.local
# Fill NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, GEMINI_API_KEY
npm install
npm run dev
```

## Verification

```bash
npm run lint
npm run build
```
