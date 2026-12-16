"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Car,
  CheckCircle2,
  Loader2,
  Plus,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { UserRole, Vehicle } from "@/types/claimlens";

interface VehiclesRegistryProps {
  initialVehicles: Vehicle[];
  userRole: UserRole;
  userId: string;
}

export function VehiclesRegistry({
  initialVehicles,
  userRole,
  userId,
}: VehiclesRegistryProps) {
  const router = useRouter();
  const [vehicles, setVehicles] = useState<Vehicle[]>(initialVehicles);
  const [modalOpen, setModalOpen] = useState(false);

  const [plateNumber, setPlateNumber] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("2024");
  const [color, setColor] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isManager = userRole === "manager" || userRole === "admin";

  async function handleAddVehicle(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const supabase = createClient();
      const { data, error: insertError } = await supabase
        .from("vehicles")
        .insert({
          plate_number: plateNumber.trim().toUpperCase(),
          brand: brand.trim(),
          model: model.trim(),
          year: year ? parseInt(year, 10) : null,
          color: color.trim() || null,
          is_active: true,
          created_by: userId,
        })
        .select("*")
        .single();

      if (insertError) {
        if (insertError.code === "42501") {
          throw new Error(
            "RLS Policy: Only Manager or Admin accounts can add vehicles. Upgrade your profile role in Supabase."
          );
        }
        throw new Error(insertError.message);
      }

      if (data) {
        setVehicles((prev) =>
          [...prev, data as Vehicle].sort((a, b) =>
            a.plate_number.localeCompare(b.plate_number)
          )
        );
      }
      setPlateNumber("");
      setBrand("");
      setModel("");
      setColor("");
      setModalOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add vehicle");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Fleet Vehicle Registry
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {vehicles.length} vehicles synchronized from Supabase{" "}
            <code className="font-mono text-xs text-emerald-400">public.vehicles</code>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setError(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
        >
          <Plus className="h-4 w-4" />
          Add Vehicle
        </button>
      </div>

      {!isManager && (
        <div className="flex items-center gap-2.5 rounded-xl border border-sky-500/25 bg-sky-500/10 px-4 py-3 text-xs text-sky-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-sky-400" />
          <span>
            Signed in as <strong>Field Agent</strong>. You can view the entire fleet and
            submit inspections; adding or editing fleet vehicles requires Manager/Admin RLS
            privileges.
          </span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {vehicles.map((vehicle) => (
          <div
            key={vehicle.id}
            className="rounded-2xl border border-slate-800/80 bg-[#0b1120]/90 p-5 transition hover:border-slate-700"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-950 text-emerald-400">
                  <Car className="h-5 w-5" />
                </span>
                <div>
                  <span className="inline-block rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                    {vehicle.plate_number}
                  </span>
                  <h3 className="mt-1.5 text-sm font-semibold text-white">
                    {vehicle.brand} {vehicle.model}
                  </h3>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                  vehicle.is_active
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-slate-700 bg-slate-800 text-slate-400"
                }`}
              >
                <CheckCircle2 className="h-3 w-3" />
                {vehicle.is_active ? "Active" : "Inactive"}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-800/80 pt-3 text-xs">
              <div>
                <span className="text-slate-500">Model Year</span>
                <p className="font-mono text-slate-200">{vehicle.year ?? "—"}</p>
              </div>
              <div>
                <span className="text-slate-500">Color</span>
                <p className="text-slate-200">{vehicle.color ?? "—"}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add Vehicle Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0d1424] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-white">Register Fleet Vehicle</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddVehicle} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Plate Number *
                </label>
                <input
                  type="text"
                  required
                  value={plateNumber}
                  onChange={(e) => setPlateNumber(e.target.value)}
                  placeholder="B 2045 KLA"
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-mono uppercase text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Brand *
                  </label>
                  <input
                    type="text"
                    required
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="Toyota"
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Model *
                  </label>
                  <input
                    type="text"
                    required
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="Veloz"
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Year
                  </label>
                  <input
                    type="number"
                    min={1990}
                    max={2030}
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Color
                  </label>
                  <input
                    type="text"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    placeholder="Platinum White"
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Vehicle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
