import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { InspectionWorkbench } from "@/components/InspectionWorkbench";
import type {
  DamageDetection,
  Inspection,
  InspectionPhoto,
  Profile,
  UserRole,
} from "@/types/claimlens";

export const dynamic = "force-dynamic";

async function signPhotoUrls(
  supabase: Awaited<ReturnType<typeof createClient>>,
  photos: InspectionPhoto[]
): Promise<InspectionPhoto[]> {
  return Promise.all(
    photos.map(async (photo) => {
      const { data } = await supabase.storage
        .from("inspection-photos")
        .createSignedUrl(photo.storage_path, 3600);
      return {
        ...photo,
        signed_url: data?.signedUrl ?? undefined,
      };
    })
  );
}

export default async function InspectionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const [{ data: profile }, { data: inspectionData, error }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("inspections")
      .select(
        `
        *,
        vehicles (*),
        inspection_photos (*),
        damage_detections (*)
      `
      )
      .eq("id", id)
      .single(),
  ]);

  if (error || !inspectionData) {
    notFound();
  }

  const inspection = inspectionData as Inspection;
  const rawPhotos = (inspection.inspection_photos ?? []) as InspectionPhoto[];
  const detections = (inspection.damage_detections ?? []) as DamageDetection[];

  // Find latest opposite-type inspection for the same vehicle (Check-In vs Check-Out)
  const oppositeType =
    inspection.inspection_type === "check_out" ? "check_in" : "check_out";

  const { data: comparisonData } = await supabase
    .from("inspections")
    .select(
      `
      *,
      inspection_photos (*),
      damage_detections (*)
    `
    )
    .eq("vehicle_id", inspection.vehicle_id)
    .eq("inspection_type", oppositeType)
    .neq("id", inspection.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const comparisonInspection = (comparisonData as Inspection | null) ?? null;
  const rawComparisonPhotos = (comparisonInspection?.inspection_photos ??
    []) as InspectionPhoto[];
  const comparisonDetections = (comparisonInspection?.damage_detections ??
    []) as DamageDetection[];

  const [signedPhotos, signedComparisonPhotos] = await Promise.all([
    signPhotoUrls(supabase, rawPhotos),
    signPhotoUrls(supabase, rawComparisonPhotos),
  ]);

  const userProfile = profile as Profile | null;
  const userRole: UserRole = userProfile?.role ?? "field_agent";

  return (
    <AppShell
      userEmail={user.email ?? ""}
      userName={userProfile?.full_name}
      userRole={userRole}
    >
      <InspectionWorkbench
        inspection={inspection}
        photos={signedPhotos}
        initialDetections={detections}
        comparisonInspection={comparisonInspection}
        comparisonPhotos={signedComparisonPhotos}
        comparisonDetections={comparisonDetections}
        userRole={userRole}
        userId={user.id}
      />
    </AppShell>
  );
}
