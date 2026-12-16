"use client";

import { useState } from "react";
import {
  DAMAGE_CLASS_META,
  SEVERITY_META,
  type BoundingBox,
  type DamageClass,
  type DamageSeverity,
} from "@/types/claimlens";

export interface OverlayDetection {
  id?: string;
  damage_class: DamageClass;
  confidence: number;
  bbox: BoundingBox;
  severity: DamageSeverity;
  human_verified?: boolean;
  human_rejected?: boolean;
}

interface DamageOverlayViewerProps {
  imageUrl: string;
  alt: string;
  detections: OverlayDetection[];
  fallbackWidth?: number;
  fallbackHeight?: number;
  selectedId?: string | null;
  onSelectDetection?: (det: OverlayDetection, index: number) => void;
  className?: string;
}

export function DamageOverlayViewer({
  imageUrl,
  alt,
  detections,
  fallbackWidth = 1000,
  fallbackHeight = 1000,
  selectedId,
  onSelectDetection,
  className = "",
}: DamageOverlayViewerProps) {
  const [dims, setDims] = useState<{ width: number; height: number }>({
    width: fallbackWidth,
    height: fallbackHeight,
  });

  const vw = dims.width > 0 ? dims.width : 1000;
  const vh = dims.height > 0 ? dims.height : 1000;

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-slate-800 bg-slate-950 flex items-center justify-center ${className}`}
    >
      <div className="relative inline-block max-w-full max-h-full">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt={alt}
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              setDims({ width: img.naturalWidth, height: img.naturalHeight });
            }
          }}
          className="block max-h-[460px] w-auto max-w-full object-contain select-none"
        />

        <svg
          viewBox={`0 0 ${vw} ${vh}`}
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {detections.map((det, idx) => {
            const isNormalized =
              det.bbox.x2 <= 1.05 &&
              det.bbox.y2 <= 1.05 &&
              det.bbox.x1 >= 0 &&
              det.bbox.y1 >= 0;

            const x1 = isNormalized ? det.bbox.x1 * vw : det.bbox.x1;
            const y1 = isNormalized ? det.bbox.y1 * vh : det.bbox.y1;
            const x2 = isNormalized ? det.bbox.x2 * vw : det.bbox.x2;
            const y2 = isNormalized ? det.bbox.y2 * vh : det.bbox.y2;

            const boxW = Math.max(4, x2 - x1);
            const boxH = Math.max(4, y2 - y1);

            const isRejected = Boolean(det.human_rejected);
            const isVerified = Boolean(det.human_verified) && !isRejected;
            const isSelected =
              selectedId != null && (det.id === selectedId || String(idx) === selectedId);

            const strokeColor = isRejected
              ? "#64748b"
              : isVerified
              ? "#10b981"
              : SEVERITY_META[det.severity]?.color ??
                DAMAGE_CLASS_META[det.damage_class]?.color ??
                "#f59e0b";

            const strokeW = Math.max(2, vw * (isSelected ? 0.0055 : 0.0038));
            const fontSize = Math.max(11, Math.round(vw * 0.018));
            const labelText = `${DAMAGE_CLASS_META[det.damage_class]?.label ?? det.damage_class} ${Math.round(
              det.confidence * 100
            )}%${isVerified ? " ✓" : isRejected ? " ✕" : ""}`;

            const labelWidth = Math.min(vw - x1, labelText.length * fontSize * 0.58 + fontSize * 0.8);
            const labelHeight = fontSize * 1.45;
            const labelY = y1 > labelHeight + 4 ? y1 - labelHeight - 2 : y1 + 2;

            return (
              <g
                key={det.id ?? `${det.damage_class}-${idx}`}
                className={onSelectDetection ? "pointer-events-auto cursor-pointer" : ""}
                opacity={isRejected ? 0.45 : 1}
                onClick={() => onSelectDetection?.(det, idx)}
              >
                <rect
                  x={x1}
                  y={y1}
                  width={boxW}
                  height={boxH}
                  fill={strokeColor}
                  fillOpacity={isSelected ? 0.18 : 0.08}
                  stroke={strokeColor}
                  strokeWidth={strokeW}
                  strokeDasharray={isRejected ? `${strokeW * 2} ${strokeW * 2}` : undefined}
                  rx={Math.max(2, vw * 0.004)}
                />
                <rect
                  x={x1}
                  y={labelY}
                  width={Math.max(labelWidth, 40)}
                  height={labelHeight}
                  fill={strokeColor}
                  rx={Math.max(2, vw * 0.003)}
                />
                <text
                  x={x1 + fontSize * 0.35}
                  y={labelY + fontSize * 1.05}
                  fill="#030712"
                  fontSize={fontSize}
                  fontWeight="700"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {labelText}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
