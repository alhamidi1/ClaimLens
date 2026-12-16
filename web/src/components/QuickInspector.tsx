"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Loader2,
  Save,
  ScanSearch,
  UploadCloud,
  ArrowRight,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { DamageOverlayViewer } from "@/components/DamageOverlayViewer";
import {
  DAMAGE_CLASS_META,
  SEVERITY_META,
  type InspectPredictionResponse,
  type InspectionType,
  type PhotoAngle,
  type Vehicle,
} from "@/types/claimlens";

interface QuickInspectorProps {
  vehicles: Vehicle[];
  userId: string;
}

const ANGLES: { value: PhotoAngle; label: string }[] = [
  { value: "front", label: "Front Bumper & Hood" },
  { value: "rear", label: "Rear Bumper & Trunk" },
  { value: "left", label: "Left Side Panels" },
  { value: "right", label: "Right Side Panels" },
  { value: "closeup", label: "Damage Close-Up" },
];

export function QuickInspector({ vehicles, userId }: QuickInspectorProps) {
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(
    vehicles[0]?.id ?? ""
  );
  const [inspectionType, setInspectionType] =
    useState<InspectionType>("check_out");
  const [angle, setAngle] = useState<PhotoAngle>("front");
  const [odometerKm, setOdometerKm] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [prediction, setPrediction] = useState<InspectPredictionResponse | null>(
    null
  );
  const [savedInspectionId, setSavedInspectionId] = useState<string | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    if (!picked) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
    setPrediction(null);
    setSavedInspectionId(null);
    setError(null);
  }

  async function handleRunScan() {
    if (!file) {
      setError("Please select a vehicle photo first.");
      return;
    }
    setScanning(true);
    setError(null);
    setSavedInspectionId(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/inspect", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Damage inference failed");
      }
      setPrediction(data as InspectPredictionResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run AI scan");
    } finally {
      setScanning(false);
    }
  }

  async function handleSaveInspection() {
    if (!file || !prediction) {
      setError("Run an AI scan before saving the inspection.");
      return;
    }
    if (!selectedVehicleId) {
      setError("Please select a vehicle from the fleet.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const supabase = createClient();

      // 1. Create inspection record
      const { data: inspection, error: inspErr } = await supabase
        .from("inspections")
        .insert({
          vehicle_id: selectedVehicleId,
          inspector_id: userId,
          inspection_type: inspectionType,
          status: "pending_review",
          odometer_km: odometerKm ? parseInt(odometerKm, 10) : null,
          notes: notes.trim() || null,
        })
        .select("id")
        .single();

      if (inspErr || !inspection) {
        throw new Error(inspErr?.message || "Could not create inspection row");
      }

      // 2. Upload image to Supabase Storage bucket 'inspection-photos'
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const storagePath = `${userId}/${inspection.id}/${angle}-${Date.now()}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from("inspection-photos")
        .upload(storagePath, file, {
          contentType: file.type || "image/jpeg",
          upsert: false,
        });

      if (uploadErr) {
        throw new Error(`Storage upload failed: ${uploadErr.message}`);
      }

      // 3. Create inspection_photos row
      const { data: photoRow, error: photoErr } = await supabase
        .from("inspection_photos")
        .insert({
          inspection_id: inspection.id,
          angle,
          storage_path: storagePath,
          model_version: prediction.model_version,
          inference_latency_ms: prediction.inference_latency_ms,
        })
        .select("id")
        .single();

      if (photoErr || !photoRow) {
        throw new Error(photoErr?.message || "Could not create photo metadata row");
      }

      // 4. Insert damage detections if any
      if (prediction.detections.length > 0) {
        const detectionRows = prediction.detections.map((det) => ({
          photo_id: photoRow.id,
          inspection_id: inspection.id,
          damage_class: det.damage_class,
          confidence: det.confidence,
          bbox: det.bbox,
          severity: det.severity,
        }));

        const { error: detErr } = await supabase
          .from("damage_detections")
          .insert(detectionRows);

        if (detErr) {
          throw new Error(`Detections insert failed: ${detErr.message}`);
        }
      }

      setSavedInspectionId(inspection.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save inspection");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120]/90 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <ScanSearch className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">
              Quick AI Damage Inspector
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Upload a vehicle photo to run YOLOv8 / Gemini Vision CarDD detection and log a
            Check-In or Check-Out inspection directly to Supabase.
          </p>
        </div>
        {prediction && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 font-mono text-xs text-emerald-300">
            <Cpu className="h-3.5 w-3.5" />
            <span>{prediction.model_version}</span>
            <span className="text-slate-500">·</span>
            <span>{prediction.inference_latency_ms}ms</span>
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Controls */}
        <div className="lg:col-span-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Fleet Vehicle
            </label>
            <select
              value={selectedVehicleId}
              onChange={(e) => setSelectedVehicleId(e.target.value)}
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plate_number} — {v.brand} {v.model} ({v.year ?? "N/A"})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Inspection Type
              </label>
              <div className="grid grid-cols-2 rounded-xl border border-slate-800 bg-slate-950 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setInspectionType("check_in")}
                  className={`rounded-lg py-1.5 font-medium transition ${
                    inspectionType === "check_in"
                      ? "bg-sky-500 text-slate-950"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  Check-In
                </button>
                <button
                  type="button"
                  onClick={() => setInspectionType("check_out")}
                  className={`rounded-lg py-1.5 font-medium transition ${
                    inspectionType === "check_out"
                      ? "bg-amber-500 text-slate-950"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  Check-Out
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Photo Angle
              </label>
              <select
                value={angle}
                onChange={(e) => setAngle(e.target.value as PhotoAngle)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                {ANGLES.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Odometer (km)
              </label>
              <input
                type="number"
                min={0}
                value={odometerKm}
                onChange={(e) => setOdometerKm(e.target.value)}
                placeholder="42150"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Field Notes
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Returned at airport gate"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Vehicle Photo
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950/60 px-4 py-5 text-center transition hover:border-emerald-500/60 hover:bg-slate-900/60">
              <UploadCloud className="h-6 w-6 text-emerald-400 mb-1.5" />
              <span className="text-xs font-medium text-slate-200">
                {file ? file.name : "Click to upload JPG, PNG, or WebP"}
              </span>
              <span className="mt-0.5 text-[11px] text-slate-500">
                Runs CarDD 6-class damage detection with SVG boxes
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleRunScan}
              disabled={!file || scanning || saving}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {scanning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Scanning...
                </>
              ) : (
                <>
                  <ScanSearch className="h-4 w-4" />
                  Run AI Scan
                </>
              )}
            </button>

            {prediction && (
              <button
                type="button"
                onClick={handleSaveInspection}
                disabled={saving || Boolean(savedInspectionId)}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-2.5 text-sm font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : savedInspectionId ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Saved
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save to Fleet DB
                  </>
                )}
              </button>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {savedInspectionId && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <span>Inspection saved &amp; queued for HITL review.</span>
              <Link
                href={`/inspections/${savedInspectionId}`}
                className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:underline shrink-0"
              >
                Open Workbench
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>

        {/* Visual Output */}
        <div className="lg:col-span-7 space-y-4">
          {previewUrl ? (
            <DamageOverlayViewer
              imageUrl={previewUrl}
              alt="Inspection preview with bounding boxes"
              detections={prediction?.detections ?? []}
              fallbackWidth={prediction?.image_width ?? 1000}
              fallbackHeight={prediction?.image_height ?? 1000}
              className="min-h-[300px]"
            />
          ) : (
            <div className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-950/70 p-6 text-center">
              <ScanSearch className="h-10 w-10 text-slate-700 mb-3" />
              <p className="text-sm font-medium text-slate-300">
                Bounding Box Preview Canvas
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Select a vehicle photo and click &ldquo;Run AI Scan&rdquo; to render SVG
                CarDD bounding boxes with confidence &amp; severity badges.
              </p>
            </div>
          )}

          {prediction && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Detected Damages ({prediction.detection_count})
                </h4>
                <span className="font-mono text-[11px] text-slate-500">
                  mode: {prediction.inference_mode}
                </span>
              </div>

              {prediction.detections.length === 0 ? (
                <p className="text-xs text-emerald-400">
                  No exterior damage detected — vehicle panel appears clean.
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {prediction.detections.map((det, idx) => {
                    const clsMeta = DAMAGE_CLASS_META[det.damage_class];
                    const sevMeta = SEVERITY_META[det.severity];
                    return (
                      <div
                        key={`${det.damage_class}-${idx}`}
                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: clsMeta.color }}
                            />
                            <span className="text-xs font-semibold text-white">
                              {clsMeta.label}
                            </span>
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                            conf {(det.confidence * 100).toFixed(1)}% · bbox [
                            {Math.round(det.bbox.x1)},{Math.round(det.bbox.y1)},
                            {Math.round(det.bbox.x2)},{Math.round(det.bbox.y2)}]
                          </p>
                        </div>
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-medium ${sevMeta.badgeClass}`}
                        >
                          {sevMeta.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
