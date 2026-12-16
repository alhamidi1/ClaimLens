"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  GitCompare,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  X,
  FileText,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { DamageOverlayViewer } from "@/components/DamageOverlayViewer";
import {
  DAMAGE_CLASS_META,
  SEVERITY_META,
  STATUS_META,
  type DamageDetection,
  type Inspection,
  type InspectionPhoto,
  type InspectionStatus,
  type UserRole,
} from "@/types/claimlens";

interface InspectionWorkbenchProps {
  inspection: Inspection;
  photos: InspectionPhoto[];
  initialDetections: DamageDetection[];
  comparisonInspection: Inspection | null;
  comparisonPhotos: InspectionPhoto[];
  comparisonDetections: DamageDetection[];
  userRole: UserRole;
  userId: string;
}

export function InspectionWorkbench({
  inspection,
  photos,
  initialDetections,
  comparisonInspection,
  comparisonPhotos,
  comparisonDetections,
  userRole,
  userId,
}: InspectionWorkbenchProps) {
  const router = useRouter();
  const [status, setStatus] = useState<InspectionStatus>(inspection.status);
  const [detections, setDetections] =
    useState<DamageDetection[]>(initialDetections);
  const [selectedPhotoId, setSelectedPhotoId] = useState<string>(
    photos[0]?.id ?? ""
  );
  const [selectedDetectionId, setSelectedDetectionId] = useState<string | null>(
    null
  );

  const [overrideDrafts, setOverrideDrafts] = useState<Record<string, string>>(
    () =>
      Object.fromEntries(
        initialDetections.map((d) => [d.id, d.override_notes ?? ""])
      )
  );

  const [managerNotes, setManagerNotes] = useState(
    inspection.manager_notes ?? ""
  );
  const [aiSummary, setAiSummary] = useState(inspection.ai_summary ?? "");

  const [busyDetectionId, setBusyDetectionId] = useState<string | null>(null);
  const [decisionBusy, setDecisionBusy] = useState<string | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const isManager = userRole === "manager" || userRole === "admin";

  const activePhoto =
    photos.find((p) => p.id === selectedPhotoId) ?? photos[0] ?? null;

  const activePhotoDetections = useMemo(
    () =>
      activePhoto
        ? detections.filter((d) => d.photo_id === activePhoto.id)
        : detections,
    [activePhoto, detections]
  );

  // Pair matching angle for Check-In vs Check-Out side-by-side comparison
  const matchedComparisonPhoto = useMemo(() => {
    if (comparisonPhotos.length === 0) return null;
    if (activePhoto) {
      const sameAngle = comparisonPhotos.find(
        (p) => p.angle === activePhoto.angle
      );
      if (sameAngle) return sameAngle;
    }
    return comparisonPhotos[0];
  }, [activePhoto, comparisonPhotos]);

  const matchedComparisonDetections = useMemo(() => {
    if (!matchedComparisonPhoto) return [];
    return comparisonDetections.filter(
      (d) => d.photo_id === matchedComparisonPhoto.id
    );
  }, [matchedComparisonPhoto, comparisonDetections]);

  async function updateDetectionVerification(
    detId: string,
    patch: {
      human_verified?: boolean;
      human_rejected?: boolean;
      override_notes?: string | null;
    }
  ) {
    setBusyDetectionId(detId);
    setFeedback(null);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("damage_detections")
        .update(patch)
        .eq("id", detId);

      if (error) {
        if (error.code === "42501") {
          throw new Error(
            "RLS Policy: Manager or Admin role is required to verify/reject detections."
          );
        }
        throw new Error(error.message);
      }

      setDetections((prev) =>
        prev.map((d) => (d.id === detId ? { ...d, ...patch } : d))
      );
      setFeedback({ type: "success", text: "Detection review saved." });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update detection",
      });
    } finally {
      setBusyDetectionId(null);
    }
  }

  async function handleInspectionDecision(nextStatus: InspectionStatus) {
    setDecisionBusy(nextStatus);
    setFeedback(null);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("inspections")
        .update({
          status: nextStatus,
          manager_notes: managerNotes.trim() || null,
          reviewed_by: userId,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", inspection.id);

      if (error) {
        if (error.code === "42501") {
          throw new Error(
            "RLS Policy: Manager or Admin role is required to approve or dispute inspections."
          );
        }
        throw new Error(error.message);
      }

      setStatus(nextStatus);
      setFeedback({
        type: "success",
        text: `Inspection marked as ${STATUS_META[nextStatus].label}.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save decision",
      });
    } finally {
      setDecisionBusy(null);
    }
  }

  async function handleGenerateReport() {
    setReportBusy(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/reports/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inspectionId: inspection.id,
          managerNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gemini report generation failed");
      }

      setAiSummary(data.summary);
      setFeedback({
        type: "success",
        text: data.saved
          ? "Gemini 3.5 Flash Lite audit report generated and saved to Supabase."
          : `Gemini report generated (${data.saveNote ?? "preview only"}).`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to generate report",
      });
    } finally {
      setReportBusy(false);
    }
  }

  const stMeta = STATUS_META[status];
  const verifiedCount = detections.filter(
    (d) => d.human_verified && !d.human_rejected
  ).length;
  const rejectedCount = detections.filter((d) => d.human_rejected).length;
  const pendingCount = detections.length - verifiedCount - rejectedCount;

  const isCurrentCheckOut = inspection.inspection_type === "check_out";

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Link
            href="/inspections"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-emerald-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Review Queue
          </Link>

          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1 font-mono text-sm font-bold text-white">
              {inspection.vehicles?.plate_number ?? "Unknown Plate"}
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-white">
              {inspection.vehicles?.brand} {inspection.vehicles?.model}
            </h1>
            <span
              className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold ${
                isCurrentCheckOut
                  ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                  : "border-sky-500/30 bg-sky-500/10 text-sky-300"
              }`}
            >
              {isCurrentCheckOut ? "Check-Out" : "Check-In"}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-medium ${stMeta.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${stMeta.dotClass}`} />
              {stMeta.label}
            </span>
          </div>

          <p className="text-xs text-slate-400">
            Inspection ID:{" "}
            <span className="font-mono text-slate-300">{inspection.id}</span> ·
            Odometer:{" "}
            <span className="font-mono text-slate-300">
              {inspection.odometer_km != null
                ? `${inspection.odometer_km.toLocaleString()} km`
                : "N/A"}
            </span>{" "}
            · Logged {new Date(inspection.created_at).toLocaleString()}
          </p>
        </div>

        <button
          type="button"
          onClick={handleGenerateReport}
          disabled={reportBusy}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 text-xs font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:brightness-110 disabled:opacity-60"
        >
          {reportBusy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Generating Report...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Generate Gemini Report
            </>
          )}
        </button>
      </div>

      {!isManager && (
        <div className="flex items-center gap-2.5 rounded-xl border border-sky-500/25 bg-sky-500/10 px-4 py-3 text-xs text-sky-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-sky-400" />
          <span>
            You are signed in as <strong>Field Agent</strong>. Approving, disputing,
            or overriding detections requires a <strong>Manager</strong> or{" "}
            <strong>Admin</strong> role in Supabase.
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs ${
            feedback.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
              : "border-rose-500/30 bg-rose-500/10 text-rose-200"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Main Viewer + HITL Detections Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Photo Viewer + Angle Switcher */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120]/90 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">
                Inspection Photo &amp; SVG Bounding Boxes
              </h2>
              {photos.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {photos.map((photo) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => setSelectedPhotoId(photo.id)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium capitalize transition ${
                        activePhoto?.id === photo.id
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                          : "border-slate-800 bg-slate-950 text-slate-400 hover:text-white"
                      }`}
                    >
                      {photo.angle}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {activePhoto?.signed_url ? (
              <DamageOverlayViewer
                imageUrl={activePhoto.signed_url}
                alt={`${activePhoto.angle} inspection photo`}
                detections={activePhotoDetections}
                selectedId={selectedDetectionId}
                onSelectDetection={(det) => setSelectedDetectionId(det.id ?? null)}
                className="min-h-[320px]"
              />
            ) : (
              <div className="flex min-h-[320px] items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950 text-xs text-slate-500">
                No signed photo URL available for this inspection.
              </div>
            )}

            {activePhoto && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
                <span>
                  model: {activePhoto.model_version ?? "unknown"} · latency:{" "}
                  {activePhoto.inference_latency_ms ?? 0}ms
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-emerald-400">■ Verified</span>
                  <span className="text-amber-400">■ Pending</span>
                  <span className="text-slate-500">┄ Rejected</span>
                </span>
              </div>
            )}
          </div>

          {/* Automatic Check-In vs Check-Out Comparison */}
          <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120]/90 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GitCompare className="h-4 w-4 text-cyan-400" />
                <h2 className="text-sm font-semibold text-white">
                  Side-by-Side Check-In vs. Check-Out Comparison
                </h2>
              </div>
              <span className="font-mono text-[11px] text-slate-400">
                {inspection.vehicles?.plate_number}
              </span>
            </div>

            {comparisonInspection && matchedComparisonPhoto?.signed_url && activePhoto?.signed_url ? (
              <div className="space-y-3">
                <div className="grid gap-4 sm:grid-cols-2">
                  {/* Check-In Panel */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-medium text-sky-300">
                        Check-In Baseline
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 capitalize">
                        {isCurrentCheckOut
                          ? matchedComparisonPhoto.angle
                          : activePhoto.angle}{" "}
                        ·{" "}
                        {isCurrentCheckOut
                          ? matchedComparisonDetections.length
                          : activePhotoDetections.length}{" "}
                        boxes
                      </span>
                    </div>
                    <DamageOverlayViewer
                      imageUrl={
                        isCurrentCheckOut
                          ? matchedComparisonPhoto.signed_url
                          : activePhoto.signed_url
                      }
                      alt="Check-In baseline"
                      detections={
                        isCurrentCheckOut
                          ? matchedComparisonDetections
                          : activePhotoDetections
                      }
                      className="min-h-[200px]"
                    />
                  </div>

                  {/* Check-Out Panel */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-medium text-amber-300">
                        Check-Out Return
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 capitalize">
                        {isCurrentCheckOut
                          ? activePhoto.angle
                          : matchedComparisonPhoto.angle}{" "}
                        ·{" "}
                        {isCurrentCheckOut
                          ? activePhotoDetections.length
                          : matchedComparisonDetections.length}{" "}
                        boxes
                      </span>
                    </div>
                    <DamageOverlayViewer
                      imageUrl={
                        isCurrentCheckOut
                          ? activePhoto.signed_url
                          : matchedComparisonPhoto.signed_url
                      }
                      alt="Check-Out return"
                      detections={
                        isCurrentCheckOut
                          ? activePhotoDetections
                          : matchedComparisonDetections
                      }
                      className="min-h-[200px]"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Paired against{" "}
                    <Link
                      href={`/inspections/${comparisonInspection.id}`}
                      className="text-cyan-400 hover:underline font-medium"
                    >
                      {comparisonInspection.inspection_type === "check_in"
                        ? "Check-In"
                        : "Check-Out"}{" "}
                      ({new Date(comparisonInspection.created_at).toLocaleDateString()})
                    </Link>
                  </span>
                  <span className="font-mono text-slate-400">
                    Delta:{" "}
                    {isCurrentCheckOut
                      ? activePhotoDetections.length -
                        matchedComparisonDetections.length
                      : matchedComparisonDetections.length -
                        activePhotoDetections.length}{" "}
                    detections
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/60 p-5 text-xs text-slate-400">
                No paired{" "}
                {isCurrentCheckOut ? "Check-In" : "Check-Out"} inspection found yet
                for{" "}
                <strong className="text-slate-200">
                  {inspection.vehicles?.plate_number}
                </strong>
                . Log both a Check-In and Check-Out for this vehicle to enable automatic
                side-by-side damage diffing.
              </div>
            )}
          </div>
        </div>

        {/* Right: Per-Detection HITL Verification + Manager Decision + Gemini Report */}
        <div className="lg:col-span-5 space-y-5">
          {/* Detection Verification List */}
          <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120]/90 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                AI Detections ({detections.length})
              </h2>
              <div className="flex items-center gap-2 font-mono text-[11px]">
                <span className="text-emerald-400">{verifiedCount}✓</span>
                <span className="text-amber-400">{pendingCount}⏳</span>
                <span className="text-slate-500">{rejectedCount}✕</span>
              </div>
            </div>

            {detections.length === 0 ? (
              <p className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs text-emerald-400">
                No damage detections recorded for this inspection.
              </p>
            ) : (
              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {detections.map((det) => {
                  const clsMeta = DAMAGE_CLASS_META[det.damage_class];
                  const sevMeta = SEVERITY_META[det.severity];
                  const isBusy = busyDetectionId === det.id;
                  const isSelected = selectedDetectionId === det.id;

                  return (
                    <div
                      key={det.id}
                      onClick={() => setSelectedDetectionId(det.id)}
                      className={`rounded-xl border p-3.5 transition cursor-pointer ${
                        isSelected
                          ? "border-emerald-500/50 bg-slate-900"
                          : "border-slate-800 bg-slate-950/70 hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: clsMeta.color }}
                          />
                          <span className="text-xs font-semibold text-white">
                            {clsMeta.label}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {(det.confidence * 100).toFixed(1)}%
                          </span>
                        </div>
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-medium ${sevMeta.badgeClass}`}
                        >
                          {sevMeta.label}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => {
                            e.stopPropagation();
                            updateDetectionVerification(det.id, {
                              human_verified: true,
                              human_rejected: false,
                            });
                          }}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                            det.human_verified && !det.human_rejected
                              ? "border-emerald-500 bg-emerald-500 text-slate-950"
                              : "border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-500/50"
                          }`}
                        >
                          <Check className="h-3 w-3" />
                          Verify
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => {
                            e.stopPropagation();
                            updateDetectionVerification(det.id, {
                              human_verified: false,
                              human_rejected: true,
                            });
                          }}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                            det.human_rejected
                              ? "border-rose-500 bg-rose-500 text-white"
                              : "border-slate-700 bg-slate-900 text-slate-300 hover:border-rose-500/50"
                          }`}
                        >
                          <X className="h-3 w-3" />
                          Reject
                        </button>

                        {(det.human_verified || det.human_rejected) && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={(e) => {
                              e.stopPropagation();
                              updateDetectionVerification(det.id, {
                                human_verified: false,
                                human_rejected: false,
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 px-2 py-1 text-[11px] text-slate-400 hover:text-white"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Reset
                          </button>
                        )}
                      </div>

                      <div
                        className="mt-2.5 flex gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          value={overrideDrafts[det.id] ?? ""}
                          onChange={(e) =>
                            setOverrideDrafts((prev) => ({
                              ...prev,
                              [det.id]: e.target.value,
                            }))
                          }
                          placeholder="Override note (e.g. glare / preexisting)..."
                          className="flex-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            updateDetectionVerification(det.id, {
                              override_notes:
                                overrideDrafts[det.id]?.trim() || null,
                            })
                          }
                          className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Manager Decision Card */}
          <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120]/90 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-white">
              Manager Sign-Off &amp; Notes
            </h2>

            {inspection.notes && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-400">
                <span className="font-semibold text-slate-300">Field Agent Note: </span>
                {inspection.notes}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Manager Review Notes
              </label>
              <textarea
                rows={3}
                value={managerNotes}
                onChange={(e) => setManagerNotes(e.target.value)}
                placeholder="Document repair liability, pre-existing wear, or deposit hold reason..."
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={Boolean(decisionBusy)}
                onClick={() => handleInspectionDecision("approved")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
              >
                {decisionBusy === "approved" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Approve Clean
              </button>

              <button
                type="button"
                disabled={Boolean(decisionBusy)}
                onClick={() => handleInspectionDecision("disputed")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-60"
              >
                {decisionBusy === "disputed" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldAlert className="h-4 w-4" />
                )}
                Flag Dispute
              </button>
            </div>
          </div>

          {/* Gemini AI Report Card */}
          <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120]/90 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-emerald-400" />
                <h2 className="text-sm font-semibold text-white">
                  Gemini Audit &amp; Dispute Summary
                </h2>
              </div>
              <span className="font-mono text-[10px] text-slate-500">
                gemini-3.5-flash-lite
              </span>
            </div>

            {aiSummary ? (
              <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 text-xs leading-relaxed text-slate-200 whitespace-pre-wrap">
                {aiSummary}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Click &ldquo;Generate Gemini Report&rdquo; above to synthesize
                verified detections, Check-In/Out context, and manager notes into an
                insurance-ready summary.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
