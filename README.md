# ClaimLens — AI Vehicle Damage Inspection Ecosystem

**Deep Learning Final Project (Odd Semester 2026/2027)**  
Department of Informatics (International Program), Universitas Islam Indonesia

- **Live Web App (Vercel):** https://claimlens-web-kappa.vercel.app
- **GitHub Repository:** https://github.com/alhamidi1/ClaimLens
- **Supabase Backend:** `claimlens` (`ap-southeast-1`, Postgres + Auth + Storage + RLS)

ClaimLens is an AI-powered vehicle damage inspection ecosystem designed for **SMB car rental fleets, used-car dealers, and local workshops**. It combines a **Flutter mobile app** for guided 5-angle field walkarounds, a **Next.js web dashboard** for human-in-the-loop review and fleet analytics, a shared **Supabase** backend with Auth & Row Level Security (RLS), a **YOLOv8 Deep Learning service** trained on the **CarDD** dataset, and **Google Gemini API** for dispute-ready inspection reports.

---

## Why ClaimLens?

Enterprise vehicle inspection tools (Tractable, Ravin AI, Bdeo, Click-Ins) sit behind custom enterprise contracts or require expensive fixed camera arches. Meanwhile, automated "black-box" AI damage billing has triggered major customer backlash and regulatory scrutiny.

ClaimLens addresses both gaps:
1. **Zero-Hardware SMB SaaS:** Runs on any smartphone and browser—no fixed camera arches or enterprise minimum commitments.
2. **Human-in-the-Loop by Design:** Mobile AI flags and localizes damage instantly, while **fleet managers review, verify, or override** every detection on the web dashboard before any customer is billed.
3. **Check-In vs. Check-Out Traceability + AI Reports:** Pairs specialized vision localization (YOLOv8 on CarDD) with server-side Gemini API to generate transparent, dispute-ready inspection summaries.

---

## Repository Structure

```text
Deep-Learning-Final-Project-ClaimLens/
├── docs/
│   └── architecture.md        # System architecture & end-to-end sequence diagrams
├── supabase/
│   └── schema.sql             # PostgreSQL schema, triggers, storage policies & seed data
├── ml-service/                # Python FastAPI + YOLOv8 (CarDD) inference & training
│   ├── app/main.py            # /health, /predict, /predict/annotated (with severity)
│   ├── scripts/
│   │   ├── prepare_cardd.py   # Downloads shawnmichael/CarDD & converts COCO -> YOLO
│   │   └── train_compare.py   # Benchmarks YOLOv8n vs YOLOv8s on held-out test split
│   ├── evaluation/            # Committed benchmark JSON & plots (confusion matrix, etc.)
│   ├── notebooks/             # Reproducible Colab/local training notebook
│   ├── tests/test_api.py      # Pytest API test suite (5/5 passing)
│   ├── Dockerfile
│   └── requirements.txt
├── web/                       # Next.js App Router Manager Dashboard (deployed on Vercel)
│   ├── src/app/               # /, /dashboard, /inspections, /inspections/[id], /vehicles
│   └── src/app/api/           # /api/inspect (ML proxy + Gemini fallback), /api/reports/generate
└── mobile/                    # Flutter Field Inspection Mobile App (Android APK + Web)
    ├── lib/                   # Auth, Home, Guided 5-Angle Walkaround, BboxOverlay CustomPainter
    └── test/                  # Model parsing & BboxOverlay widget tests (5/5 passing)
```

---

## CarDD Deep Learning Benchmark (`YOLOv8n` vs `YOLOv8s`)

- **Dataset:** `shawnmichael/CarDD` (*Wang et al., IEEE T-ITS 2023*) — 4,000 high-resolution images (`2,816` train / `810` val / `374` test; `8,740` annotated boxes across 6 classes: `dent`, `scratch`, `crack`, `glass_shatter`, `lamp_broken`, `tire_flat`).
- **Training Setup:** Transfer Learning from COCO pretrained weights, `imgsz=640`, `epochs=5`, Apple M1 Pro (`device="mps"`).

| Model | mAP@0.5 | mAP@0.5:0.95 | Precision | Recall | F1 | Weight Size | Avg Latency |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **YOLOv8n (Baseline, Selected)** | 0.5943 | **0.4452** | **0.6533** | 0.5558 | **0.6006** | **6.18 MB** | **40.93 ms/img** |
| **YOLOv8s (Candidate)** | **0.5969** | 0.4401 | 0.5893 | **0.6066** | 0.5979 | 21.46 MB | 48.25 ms/img |

Per-class `AP@0.5` (`YOLOv8n` / `YOLOv8s`): `glass_shatter` (`0.9465`/`0.9578`), `tire_flat` (`0.8840`/`0.8986`), `lamp_broken` (`0.6916`/`0.6606`), `dent` (`0.4393`/`0.4225`), `scratch` (`0.4172`/`0.4425`), `crack` (`0.1873`/`0.1996`).  
`YOLOv8n` was selected for deployment because it achieved higher `mAP@0.5:0.95` and `F1` with a 3.5x smaller footprint (`6.18 MB`) and lower latency (`40.93 ms/img`).

---

## Setup & Verification

### 1. Supabase Backend
Run `supabase/schema.sql` in your Supabase SQL Editor, create the `inspection-photos` storage bucket, and enable Google OAuth in **Authentication → Providers → Google**.

### 2. ML Service (`ml-service/`)
```bash
cd ml-service
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python scripts/prepare_cardd.py
python scripts/train_compare.py --epochs 5
pytest -v
uvicorn app.main:app --reload --port 8000
```

### 3. Web Dashboard (`web/`)
```bash
cd web
cp .env.example .env.local   # Add Supabase URL/Anon key, GEMINI_API_KEY, optional ML_SERVICE_URL
npm install
npm run lint && npm run build
npm run dev
```

### 4. Mobile App (`mobile/`)
```bash
cd mobile
flutter pub get
flutter analyze
flutter test
flutter build apk --release
```

> **Security Note:** Never commit `.env*`, Supabase `service_role` keys, or `GEMINI_API_KEY` to Git. All AI inference and Gemini summary calls run server-side only.
