import Link from "next/link";
import {
  Camera,
  CheckCircle2,
  Cpu,
  FileText,
  Layers,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  GitCompare,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AuthCard } from "@/components/AuthCard";
import { CARDD_CLASSES, DAMAGE_CLASS_META, SEVERITY_META } from "@/types/claimlens";

export const dynamic = "force-dynamic";

export default async function LandingPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const nextPath = params.next && params.next.startsWith("/") ? params.next : "/dashboard";

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 relative overflow-hidden">
      {/* Subtle radial spotlight */}
      <div className="pointer-events-none absolute inset-x-0 -top-40 h-[520px] bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.16),_transparent_65%)]" />

      <header className="relative z-10 border-b border-slate-800/70 bg-[#070b14]/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 font-semibold tracking-tight text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-500/20">
              <ShieldCheck className="h-5 w-5 text-slate-950" />
            </span>
            <span className="text-lg">
              Claim<span className="text-emerald-400">Lens</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              YOLOv8 CarDD + Gemini 3.5 Flash Lite
            </span>
            {user && (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
              >
                Open Fleet Dashboard
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-start">
          {/* Left Hero & Capabilities */}
          <div className="lg:col-span-7 space-y-8">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/80 px-3.5 py-1.5 text-xs font-medium text-slate-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Zero-Hardware SMB Automotive Inspection SaaS
              </div>

              <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl leading-[1.1]">
                Eliminate Rental Damage Disputes in{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400">
                  One Smartphone Walkaround
                </span>
              </h1>

              <p className="max-w-2xl text-base sm:text-lg text-slate-400 leading-relaxed">
                ClaimLens replaces $25,000 fixed drive-through gantries with guided
                smartphone capture, 6-class CarDD damage detection, automated Check-In vs.
                Check-Out diffs, and Human-in-the-Loop compliance sign-off.
              </p>
            </div>

            {/* Value Props */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4">
                <Camera className="h-5 w-5 text-emerald-400 mb-2.5" />
                <h3 className="text-sm font-semibold text-white">Zero Hardware</h3>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  Runs from field agent smartphones and browser uploads with zero bay
                  retrofits.
                </p>
              </div>
              <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4">
                <GitCompare className="h-5 w-5 text-cyan-400 mb-2.5" />
                <h3 className="text-sm font-semibold text-white">Check-In / Out Diff</h3>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  Side-by-side timestamped visual proof per vehicle angle &amp; plate.
                </p>
              </div>
              <div className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4">
                <FileText className="h-5 w-5 text-amber-400 mb-2.5" />
                <h3 className="text-sm font-semibold text-white">HITL + Gemini Audit</h3>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                  Managers verify/reject boxes before generating dispute-ready AI reports.
                </p>
              </div>
            </div>

            {/* 6 CarDD Classes */}
            <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120]/80 p-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-emerald-400" />
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                    6 CarDD Damage Taxonomy Classes
                  </h2>
                </div>
                <span className="font-mono text-[11px] text-slate-500">
                  bbox + confidence + severity
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {CARDD_CLASSES.map((cls) => {
                  const meta = DAMAGE_CLASS_META[cls];
                  const sev = SEVERITY_META[meta.defaultSeverity];
                  return (
                    <div
                      key={cls}
                      className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: meta.color }}
                          />
                          {meta.label}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${sev.badgeClass}`}
                        >
                          {sev.label}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-400 leading-snug">
                        {meta.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Human-in-the-Loop Compliance Pipeline */}
            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5">
              <div className="flex items-center gap-2 mb-3">
                <Cpu className="h-4 w-4 text-cyan-400" />
                <h2 className="text-sm font-semibold text-white">
                  Human-in-the-Loop Compliance Architecture
                </h2>
              </div>
              <div className="grid gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
                  <span className="font-mono text-emerald-400 font-semibold">01. Capture</span>
                  <p className="mt-1 text-slate-400">
                    Guided 5-angle walkaround stored securely in Supabase Storage.
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
                  <span className="font-mono text-cyan-400 font-semibold">02. Detect</span>
                  <p className="mt-1 text-slate-400">
                    YOLOv8 CarDD inference with automatic Gemini Vision cloud fallback.
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
                  <span className="font-mono text-amber-400 font-semibold">03. Verify</span>
                  <p className="mt-1 text-slate-400">
                    Managers verify true damage, reject false positives &amp; log overrides.
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
                  <span className="font-mono text-purple-400 font-semibold">04. Resolve</span>
                  <p className="mt-1 text-slate-400">
                    One-click Gemini 2.5 Flash audit summary &amp; Approve/Dispute sign-off.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Auth Column */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
            {params.error && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>OAuth callback failed. Please try signing in again.</span>
              </div>
            )}

            {user ? (
              <div className="rounded-2xl border border-emerald-500/30 bg-[#0d1424] p-7 shadow-2xl space-y-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-white">Signed In</h2>
                    <p className="text-xs text-slate-400">{user.email}</p>
                  </div>
                </div>
                <p className="text-sm text-slate-300">
                  Your fleet inspection session is active. Jump directly into the live
                  dashboard, run an AI scan, or review pending disputes.
                </p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <Link
                    href="/dashboard"
                    className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
                  >
                    Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/inspections"
                    className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-800"
                  >
                    Review Queue
                  </Link>
                </div>
              </div>
            ) : (
              <AuthCard nextPath={nextPath} />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
