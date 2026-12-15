# ClaimLens — System Architecture

## 1. High-Level Digital Ecosystem

```mermaid
flowchart LR
    subgraph Mobile["Flutter Mobile App (Field Agent)"]
        M1["Google Login"]
        M2["Guided Walkaround Capture"]
        M3["Live Damage Overlay"]
    end

    subgraph Web["Next.js Web App on Vercel (Fleet Manager)"]
        W1["Google Login"]
        W2["Human-in-the-Loop Review Queue"]
        W3["Check-in vs Check-out Diff"]
        W4["Server API Route (Gemini Client)"]
    end

    subgraph Supabase["Shared Supabase Backend"]
        S1["Supabase Auth (Google OAuth)"]
        S2["PostgreSQL + RLS Policies"]
        S3["Storage (inspection-photos)"]
    end

    subgraph ML["Dockerized FastAPI ML Service"]
        D1["YOLOv8 CarDD Model"]
        D2["Severity & Bounding Box Parser"]
    end

    subgraph AI["External AI API"]
        G1["Google Gemini API"]
    end

    M1 --> S1
    W1 --> S1
    M2 --> S3
    M2 --> D1
    D1 --> D2
    D2 --> M3
    M3 --> S2
    S2 --> W2
    S3 --> W3
    W2 --> W4
    W4 --> G1
    G1 --> W4
    W4 --> S2
```

## 2. End-to-End Check-Out & Human-in-the-Loop Workflow

```mermaid
sequenceDiagram
    actor Agent as Field Agent (Flutter)
    participant SB as Supabase (Auth/DB/Storage)
    participant ML as FastAPI + YOLOv8 (CarDD)
    actor Manager as Fleet Manager (Next.js)
    participant Gemini as Gemini API (Server Route)

    Agent->>SB: Sign in via Google OAuth
    Agent->>SB: Create Check-Out Inspection + Upload Photos
    Agent->>ML: POST /predict (photo)
    ML-->>Agent: Bounding boxes, classes, confidences, latency
    Agent->>SB: Save detections (status = pending_review)
    Manager->>SB: Sign in via Google OAuth & open Review Queue
    Manager->>SB: Compare Check-In vs Check-Out photos & verify/override AI boxes
    Manager->>Gemini: Request structured inspection & dispute summary (via Next.js API)
    Gemini-->>Manager: Plain-language report & repair checklist
    Manager->>SB: Approve inspection & store final report
```

## 3. Security & Access Control Boundaries
- **No frontend secrets:** `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` live exclusively in server-side environment variables (Next.js API routes / FastAPI).
- **Row Level Security (RLS):**
  - `field_agent` users can create inspections, upload photos, and view their own inspections.
  - `manager` and `admin` users can view all fleet inspections, verify/override `damage_detections`, and approve/dispute inspections.
