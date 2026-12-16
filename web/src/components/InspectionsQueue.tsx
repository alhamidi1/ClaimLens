"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardList,
  Search,
  ShieldAlert,
} from "lucide-react";
import {
  STATUS_META,
  type Inspection,
  type InspectionStatus,
} from "@/types/claimlens";

interface InspectionsQueueProps {
  inspections: Inspection[];
}

type StatusFilter = "all" | InspectionStatus;

export function InspectionsQueue({ inspections }: InspectionsQueueProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [plateSearch, setPlateSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "check_in" | "check_out">(
    "all"
  );

  const counts = useMemo(() => {
    const map: Record<StatusFilter, number> = {
      all: inspections.length,
      pending_review: 0,
      approved: 0,
      disputed: 0,
    };
    for (const item of inspections) {
      if (item.status in map) {
        map[item.status] += 1;
      }
    }
    return map;
  }, [inspections]);

  const filtered = useMemo(() => {
    const query = plateSearch.trim().toLowerCase();
    return inspections.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (typeFilter !== "all" && item.inspection_type !== typeFilter)
        return false;
      if (query) {
        const plate = item.vehicles?.plate_number?.toLowerCase() ?? "";
        const brand = item.vehicles?.brand?.toLowerCase() ?? "";
        const model = item.vehicles?.model?.toLowerCase() ?? "";
        if (!plate.includes(query) && !brand.includes(query) && !model.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [inspections, statusFilter, typeFilter, plateSearch]);

  const filterButtons: { key: StatusFilter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "pending_review", label: "Pending Review" },
    { key: "approved", label: "Approved" },
    { key: "disputed", label: "Disputed" },
  ];

  return (
    <div className="space-y-5">
      {/* Filters Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800/80 bg-[#0b1120]/90 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {filterButtons.map((btn) => {
            const active = statusFilter === btn.key;
            return (
              <button
                key={btn.key}
                type="button"
                onClick={() => setStatusFilter(btn.key)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                <span>{btn.label}</span>
                <span className="rounded-md bg-slate-900 px-1.5 py-0.5 font-mono text-[10px]">
                  {counts[btn.key]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as "all" | "check_in" | "check_out")
            }
            className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">All Types</option>
            <option value="check_in">Check-In Only</option>
            <option value="check_out">Check-Out Only</option>
          </select>

          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={plateSearch}
              onChange={(e) => setPlateSearch(e.target.value)}
              placeholder="Search plate (e.g. B 1248)..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-8 pr-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Queue List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-800/80 bg-[#0b1120]/90 p-12 text-center">
          <ClipboardList className="mx-auto h-10 w-10 text-slate-700 mb-3" />
          <h3 className="text-sm font-semibold text-white">No matching inspections</h3>
          <p className="mt-1 text-xs text-slate-500">
            Adjust your filter or run a new AI scan from the Dashboard.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0b1120]/90">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3.5 font-semibold">Vehicle</th>
                  <th className="px-4 py-3.5 font-semibold">Type</th>
                  <th className="px-4 py-3.5 font-semibold">Status</th>
                  <th className="px-4 py-3.5 font-semibold">Photos &amp; Detections</th>
                  <th className="px-4 py-3.5 font-semibold">Odometer</th>
                  <th className="px-4 py-3.5 font-semibold">Created</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Workbench</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((insp) => {
                  const stMeta = STATUS_META[insp.status];
                  const photosCount = insp.inspection_photos?.length ?? 0;
                  const detections = insp.damage_detections ?? [];
                  const verifiedCount = detections.filter((d) => d.human_verified).length;
                  const rejectedCount = detections.filter((d) => d.human_rejected).length;

                  return (
                    <tr
                      key={insp.id}
                      className="transition hover:bg-slate-900/50"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-xs font-semibold text-white">
                            {insp.vehicles?.plate_number ?? "N/A"}
                          </span>
                          <div>
                            <p className="text-xs font-semibold text-slate-200">
                              {insp.vehicles?.brand} {insp.vehicles?.model}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {insp.profiles?.full_name ||
                                insp.profiles?.email ||
                                "Inspector"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                            insp.inspection_type === "check_in"
                              ? "border-sky-500/30 bg-sky-500/10 text-sky-300"
                              : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                          }`}
                        >
                          {insp.inspection_type === "check_in"
                            ? "Check-In"
                            : "Check-Out"}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${stMeta.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${stMeta.dotClass}`}
                          />
                          {stMeta.label}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1 text-slate-300 font-mono">
                            <Camera className="h-3.5 w-3.5 text-slate-500" />
                            {photosCount}
                          </span>
                          <span className="inline-flex items-center gap-1 text-amber-300 font-mono">
                            <ShieldAlert className="h-3.5 w-3.5" />
                            {detections.length} boxes
                          </span>
                          {verifiedCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-emerald-400 text-[11px]">
                              <CheckCircle2 className="h-3 w-3" />
                              {verifiedCount}
                            </span>
                          )}
                          {rejectedCount > 0 && (
                            <span className="text-[11px] text-slate-500">
                              ({rejectedCount} rejected)
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 font-mono text-xs text-slate-300">
                        {insp.odometer_km != null
                          ? `${insp.odometer_km.toLocaleString()} km`
                          : "—"}
                      </td>

                      <td className="px-4 py-3.5 text-xs text-slate-400">
                        {new Date(insp.created_at).toLocaleDateString()}{" "}
                        <span className="text-slate-600">
                          {new Date(insp.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <Link
                          href={`/inspections/${insp.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
                        >
                          Review
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
