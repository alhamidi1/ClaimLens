import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { InspectionsQueue } from "@/components/InspectionsQueue";
import type { Inspection, Profile, UserRole } from "@/types/claimlens";

export const dynamic = "force-dynamic";

export default async function InspectionsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const [{ data: profile }, { data: inspections }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("inspections")
      .select(
        `
        *,
        vehicles (id, plate_number, brand, model, year, color),
        profiles!inspections_inspector_id_fkey (id, email, full_name, role),
        inspection_photos (id, angle),
        damage_detections (id, damage_class, severity, human_verified, human_rejected)
      `
      )
      .order("created_at", { ascending: false }),
  ]);

  const userProfile = profile as Profile | null;
  const userRole: UserRole = userProfile?.role ?? "field_agent";
  const list = (inspections ?? []) as Inspection[];

  return (
    <AppShell
      userEmail={user.email ?? ""}
      userName={userProfile?.full_name}
      userRole={userRole}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Human-in-the-Loop Review Queue
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Filter fleet inspections by review status, inspection type, or license plate.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" />
            New AI Scan
          </Link>
        </div>

        <InspectionsQueue inspections={list} />
      </div>
    </AppShell>
  );
}
