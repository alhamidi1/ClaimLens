"use client";

import { useSyncExternalStore } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
} from "recharts";
import {
  CARDD_CLASSES,
  DAMAGE_CLASS_META,
  type DamageClass,
  type InspectionStatus,
} from "@/types/claimlens";

interface DashboardChartsProps {
  damageCounts: Record<DamageClass, number>;
  statusCounts: Record<InspectionStatus, number>;
}

const STATUS_CHART_COLORS: Record<InspectionStatus, string> = {
  pending_review: "#f59e0b",
  approved: "#10b981",
  disputed: "#f43f5e",
};

const STATUS_LABELS: Record<InspectionStatus, string> = {
  pending_review: "Pending Review",
  approved: "Approved",
  disputed: "Disputed",
};

const emptySubscribe = () => () => {};

export function DashboardCharts({
  damageCounts,
  statusCounts,
}: DashboardChartsProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const classData = CARDD_CLASSES.map((cls) => ({
    key: cls,
    name: DAMAGE_CLASS_META[cls].label,
    count: damageCounts[cls] ?? 0,
    color: DAMAGE_CLASS_META[cls].color,
  }));

  const totalDetections = classData.reduce((acc, item) => acc + item.count, 0);

  const statusOrder: InspectionStatus[] = ["pending_review", "approved", "disputed"];
  const statusData = statusOrder.map((st) => ({
    key: st,
    name: STATUS_LABELS[st],
    value: statusCounts[st] ?? 0,
    color: STATUS_CHART_COLORS[st],
  }));

  const totalInspections = statusData.reduce((acc, item) => acc + item.value, 0);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Damage Class Breakdown */}
      <div className="lg:col-span-7 rounded-2xl border border-slate-800/80 bg-[#0b1120]/90 p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Damage Class Breakdown (CarDD)
            </h3>
            <p className="text-xs text-slate-400">
              {totalDetections} total detections across active fleet inspections
            </p>
          </div>
          <span className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 font-mono text-[11px] text-slate-400">
            6 Classes
          </span>
        </div>

        <div className="h-64 w-full">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={classData}
                margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
              >
                <XAxis
                  dataKey="name"
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  axisLine={{ stroke: "#1e293b" }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(148, 163, 184, 0.08)" }}
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "10px",
                    fontSize: "12px",
                    color: "#f8fafc",
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={44}>
                  {classData.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full w-full rounded-xl bg-slate-900/50 animate-pulse" />
          )}
        </div>
      </div>

      {/* Inspection Status Distribution */}
      <div className="lg:col-span-5 rounded-2xl border border-slate-800/80 bg-[#0b1120]/90 p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Inspection Review Status
            </h3>
            <p className="text-xs text-slate-400">
              {totalInspections} inspections logged in Supabase
            </p>
          </div>
          <span className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 font-mono text-[11px] text-slate-400">
            HITL Queue
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
          <div className="h-52 w-full">
            {mounted ? (
              totalInspections > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusData.filter((d) => d.value > 0)}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={76}
                      paddingAngle={4}
                      stroke="none"
                    >
                      {statusData
                        .filter((d) => d.value > 0)
                        .map((entry) => (
                          <Cell key={entry.key} fill={entry.color} />
                        ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "#334155",
                        borderRadius: "10px",
                        fontSize: "12px",
                        color: "#f8fafc",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-500">
                  No inspections saved yet
                </div>
              )
            ) : (
              <div className="h-full w-full rounded-xl bg-slate-900/50 animate-pulse" />
            )}
          </div>

          <div className="space-y-3">
            {statusData.map((item) => {
              const pct =
                totalInspections > 0
                  ? Math.round((item.value / totalInspections) * 100)
                  : 0;
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between rounded-xl border border-slate-800/70 bg-slate-950/60 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-xs font-medium text-slate-300">
                      {item.name}
                    </span>
                  </div>
                  <div className="font-mono text-xs text-white">
                    {item.value}{" "}
                    <span className="text-slate-500">({pct}%)</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
