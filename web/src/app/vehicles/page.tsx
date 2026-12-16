import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { VehiclesRegistry } from "@/components/VehiclesRegistry";
import type { Profile, UserRole, Vehicle } from "@/types/claimlens";

export const dynamic = "force-dynamic";

export default async function VehiclesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const [{ data: profile }, { data: vehicles }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("vehicles")
      .select("*")
      .order("plate_number", { ascending: true }),
  ]);

  const userProfile = profile as Profile | null;
  const userRole: UserRole = userProfile?.role ?? "field_agent";

  return (
    <AppShell
      userEmail={user.email ?? ""}
      userName={userProfile?.full_name}
      userRole={userRole}
    >
      <VehiclesRegistry
        initialVehicles={(vehicles ?? []) as Vehicle[]}
        userRole={userRole}
        userId={user.id}
      />
    </AppShell>
  );
}
