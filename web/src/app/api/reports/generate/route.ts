import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (!geminiApiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured on the server." },
        { status: 503 }
      );
    }

    const body = (await req.json()) as {
      inspectionId?: string;
      managerNotes?: string;
    };

    if (!body.inspectionId) {
      return NextResponse.json(
        { error: "Missing inspectionId" },
        { status: 400 }
      );
    }

    const { data: inspection, error: fetchError } = await supabase
      .from("inspections")
      .select(
        `
        *,
        vehicles (plate_number, brand, model, year, color),
        inspection_photos (id, angle, model_version, inference_latency_ms),
        damage_detections (id, damage_class, confidence, severity, human_verified, human_rejected, override_notes)
      `
      )
      .eq("id", body.inspectionId)
      .single();

    if (fetchError || !inspection) {
      return NextResponse.json(
        { error: fetchError?.message || "Inspection not found" },
        { status: 404 }
      );
    }

    const vehicle = inspection.vehicles as {
      plate_number: string;
      brand: string;
      model: string;
      year: number | null;
      color: string | null;
    } | null;

    const detections = (inspection.damage_detections ?? []) as Array<{
      damage_class: string;
      confidence: number;
      severity: string;
      human_verified: boolean;
      human_rejected: boolean;
      override_notes: string | null;
    }>;

    const effectiveManagerNotes =
      body.managerNotes ?? inspection.manager_notes ?? "None provided";

    const contextPayload = {
      inspection_id: inspection.id,
      type: inspection.inspection_type,
      status: inspection.status,
      odometer_km: inspection.odometer_km,
      field_notes: inspection.notes,
      manager_notes: effectiveManagerNotes,
      created_at: inspection.created_at,
      vehicle,
      photos_count: (inspection.inspection_photos ?? []).length,
      detections: detections.map((d) => ({
        class: d.damage_class,
        confidence: d.confidence,
        severity: d.severity,
        human_status: d.human_rejected
          ? "rejected_false_positive"
          : d.human_verified
          ? "human_verified"
          : "pending_human_review",
        override_notes: d.override_notes,
      })),
    };

    const ai = new GoogleGenAI({ apiKey: geminiApiKey });
    const prompt = [
      "You are the ClaimLens Fleet Insurance & Rental Operations AI Analyst.",
      "Generate a concise, structured, audit-ready Inspection & Dispute Assessment Report in Markdown based strictly on the verified database telemetry below.",
      "Include these sections:",
      "1. **Executive Summary** (1-2 sentences covering vehicle, check-in/out type, and overall condition)",
      "2. **AI & Human-in-the-Loop Findings** (summarize verified damages vs. rejected false positives vs. pending items; mention confidence & severity accurately)",
      "3. **Liability & Dispute Readiness** (assess whether check-out damage evidence supports deposit hold / repair claim or clean release)",
      "4. **Recommended Next Action** (concrete operational step for the fleet manager)",
      "Do not invent damages not listed in the telemetry. Keep total length under 260 words.",
      "",
      "Inspection Telemetry JSON:",
      JSON.stringify(contextPayload, null, 2),
    ].join("\n");

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { temperature: 0.2 },
    });

    const summary = response.text?.trim();
    if (!summary) {
      return NextResponse.json(
        { error: "Gemini returned an empty report." },
        { status: 502 }
      );
    }

    // Attempt to save to Supabase (succeeds when user has manager/admin role per RLS)
    const { error: updateError } = await supabase
      .from("inspections")
      .update({ ai_summary: summary })
      .eq("id", body.inspectionId);

    return NextResponse.json({
      summary,
      saved: !updateError,
      saveNote: updateError
        ? "Report generated, but saving to DB requires Manager/Admin RLS role."
        : "Report saved to inspection record.",
      model: "gemini-3.5-flash-lite",
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate Gemini report";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
