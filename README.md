# ClaimLens — AI Vehicle Damage Inspection Ecosystem

**Deep Learning Final Project (Odd Semester 2026/2027)**  
Department of Informatics (International Program), Universitas Islam Indonesia

ClaimLens is an AI-powered vehicle damage inspection ecosystem designed for **SMB car rental fleets, used-car dealers, and local workshops**. It combines a **Flutter mobile app** for guided field walkarounds, a **Next.js web dashboard** for human-in-the-loop review and fleet analytics, a shared **Supabase** backend with Google Login, a **YOLOv8 Deep Learning service** trained on the **CarDD** dataset, and **Gemini API** for dispute-ready inspection reports.

---

## Why ClaimLens?

Enterprise vehicle inspection tools (Tractable, Ravin AI, Bdeo, Click-Ins) sit behind custom enterprise contracts or require expensive fixed camera arches. At the same time, automated "black-box" AI damage billing has triggered major customer backlash and regulatory scrutiny.

ClaimLens addresses both gaps:
1. **Zero-Hardware SMB SaaS:** Runs on any smartphone and browser—no fixed camera arches or enterprise minimum commitments.
2. **Human-in-the-Loop by Design:** Mobile AI flags and localizes damage instantly, but **fleet managers review, verify, or override** every detection on the web dashboard before any customer is billed.
3. **Check-in vs. Check-out Traceability + AI Reports:** Pairs specialized vision localization (YOLOv8 on CarDD) with Gemini API to generate transparent, dispute-ready inspection summaries.

---

## Repository Structure

```text
Deep-Learning-Final-Project-ClaimLens/
├── docs/
│   └── architecture.md        # System architecture & end-to-end sequence diagrams
├── supabase/
│   └── schema.sql             # PostgreSQL schema, triggers, and Row Level Security (RLS)
├── ml-service/                # Python FastAPI + YOLOv8 (CarDD) inference service (Dockerized)
│   ├── app/
│   │   └── main.py
│   ├── Dockerfile
│   ├── requirements.txt
│   └── .env.example
├── web/                       # Next.js (TypeScript + Tailwind) Manager Dashboard (Vercel)
├── mobile/                    # Flutter Field Inspection Mobile App (Android APK)
└── README.md
```

---

## Core Tech Stack

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Mobile App** | Flutter (Dart) | Guided 4-angle + close-up capture, instant AI overlay, Supabase Google Login |
| **Web Dashboard** | Next.js + Tailwind CSS (Vercel) | Human-in-the-loop review queue, check-in vs. check-out diff, analytics, Gemini reports |
| **Backend & Auth** | Supabase (Postgres, Auth, Storage, RLS) | Shared database, Google OAuth, role-based access control, photo storage |
| **Deep Learning** | Ultralytics YOLOv8 (Transfer Learning on CarDD) | 6-class damage detection (`dent`, `scratch`, `crack`, `glass_shatter`, `lamp_broken`, `tire_flat`) |
| **DL Serving** | Python FastAPI + Docker | Containerized inference API (deployed on Railway / Hugging Face Spaces) |
| **AI API** | Google Gemini API (server-side only) | Converts structured detections into human-readable inspection & dispute reports |

---

## Deep Learning Experiment Plan

- **Dataset:** **CarDD** (*Wang et al., IEEE T-ITS 2023*) — 4,000 high-resolution images, 9,000+ annotated damage instances across 6 classes.
- **Models & Baseline Comparison:**
  - **Baseline:** `YOLOv8n` (Nano — lightweight, fast inference)
  - **Candidate:** `YOLOv8s` / `YOLOv8m` (higher localization accuracy)
- **Evaluation Metrics:** `mAP@0.5`, `mAP@0.5:0.95`, Precision, Recall, F1-score, per-class Confusion Matrix, and Inference Latency (ms/image).

---

## Quick Start (Current Stage)

1. **Supabase Setup:** Create a Supabase project, enable **Google OAuth**, create a private/public Storage bucket named `inspection-photos`, and execute `supabase/schema.sql` in the SQL Editor.
2. **ML Service (Local Dev):**
   ```bash
   cd ml-service
   python3 -m venv .venv && source .venv/bin/activate
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```
3. **Web & Mobile:** Scaffolding in progress (see `web/README.md` and `mobile/README.md`).

> **Security Note:** Never commit `.env` files, Supabase service-role keys, or Gemini API keys to this repository. All AI API calls must execute server-side.
