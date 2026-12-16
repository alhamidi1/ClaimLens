import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ArrowRight,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { DashboardCharts } from "@/components/DashboardCharts";
import { QuickInspector } from "@/components/QuickInspector";
import {
  CARDD_CLASSES,
  STATUS_META,
  type DamageClass,
  type Inspection,
  type InspectionStatus,
  type Profile,
  type UserRole,
  type Vehicle,
} from "@/types/claimlens";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const [{ data: profile }, { data: vehicles }, { data: inspections }, { data: detections }] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase.from("vehicles").select("*").order("plate_number", { ascending: true }),
      supabase
        .from("inspections")
        .select("*, vehicles(plate_number, brand, model)")
        .order("created_at", { ascending: false })
        .limit(25),
      supabase
        .from("damage_detections")
        .select("damage_class, severity, human_verified, human_rejected"),
    ]);

  const userProfile = profile as Profile | null;
  const userRole: UserRole = userProfile?.role ?? "field_agent";
  const vehicleList = (vehicles ?? []) as Vehicle[];
  const inspectionList = (inspections ?? []) as Inspection[];

  const damageCounts = CARDD_CLASSES.reduce((acc, cls) => {
    acc[cls] = 0;
    return acc;
  }, {} as Record<DamageClass, number>);

  for (const det of detections ?? []) {
    const cls = det.damage_class as DamageClass;
    if (cls in damageCounts) {
      damageCounts[cls] += 1;
    }
  }

  const statusCounts: Record<InspectionStatus, number> = {
    pending_review: 0,
    approved: 0,
    disputed: 0,
  };
  for (const insp of inspectionList) {
    if (insp.status in statusCounts) {
      statusCounts[insp.status] += 1;
    }
  }

  const activeVehiclesCount = vehicleList.filter((v) => v.is_active).length;

  return (
    <AppShell
      userEmail={user.email ?? ""}
      userName={userProfile?.full_name}
      userRole={userRole}
    >
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Fleet Operations Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Live Supabase telemetry, AI damage triage, and Human-in-the-Loop queue health.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              href="/inspections"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
            >
              Review Queue
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/vehicles"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
            >
              Manage Fleet ({vehicleList.length})
            </Link>
          </div>
        </div>

        {/* KPI Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120]/90 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Active Fleet</span>
              <Car className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-2 text-3xl font-bold text-white font-mono">
              {activeVehiclesCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {vehicleList.length} total vehicles registered
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120]/90 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Pending Review</span>
              <Clock className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-2 text-3xl font-bold text-amber-300 font-mono">
              {statusCounts.pending_review}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Awaiting manager verification
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120]/90 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Approved Clean</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-3xl font-bold text-emerald-300 font-mono">
              {statusCounts.approved}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Signed off by fleet reviewers
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120]/90 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Disputed Claims</span>
              <AlertTriangle className="h-4 w-4 text-rose-400" />
            </div>
            <p className="mt-2 text-3xl font-bold text-rose-300 font-mono">
              {statusCounts.disputed}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {(detections ?? []).length} total AI damage boxes logged
            </p>
          </div>
        </div>

        {/* Charts */}
        <DashboardCharts damageCounts={damageCounts} statusCounts={statusCounts} />

        {/* Quick AI Damage Inspector */}
        <QuickInspector vehicles={vehicleList} userId={user.id} />

        {/* Recent Inspections */}
        <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120]/90 p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">
                Recent Fleet Inspections
              </h3>
            </div>
            <Link
              href="/inspections"
              className="text-xs font-medium text-emerald-400 hover:underline"
            >
              View all →
            </Link>
          </div>

          {inspectionList.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              No inspections logged yet. Use the Quick AI Damage Inspector above to
              create your first Check-In or Check-Out record.
            </p>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {inspectionList.slice(0, 6).map((insp) => {
                const stMeta = STATUS_META[insp.status];
                return (
                  <Link
                    key={insp.id}
                    href={`/inspections/${insp.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 transition hover:bg-slate-900/50 rounded-lg px-2 -mx-2"
                  >
                    <div className="flex items-center gap-3">
                      <span className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-xs font-semibold text-white">
                        {insp.vehicles?.plate_number ?? "Unknown Plate"}
                      </span>
                      <div>
                        <p className="text-sm font-medium text-slate-200">
                          {insp.vehicles?.brand} {insp.vehicles?.model}
                        </p>
                        <p className="text-xs text-slate-500">
                          {insp.inspection_type === "check_in" ? "Check-In" : "Check-Out"}{" "}
                          · {new Date(insp.created_at).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${stMeta.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${stMeta.dotClass}`} />
                        {stMeta.label}
                      </span>
                      <ArrowRight className="h-4 w-4 text-slate-600" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
