export type UserRole = "field_agent" | "manager" | "admin";

export type InspectionType = "check_in" | "check_out";

export type InspectionStatus = "pending_review" | "approved" | "disputed";

export type PhotoAngle = "front" | "rear" | "left" | "right" | "closeup";

export type DamageClass =
  | "dent"
  | "scratch"
  | "crack"
  | "glass_shatter"
  | "lamp_broken"
  | "tire_flat";

export type DamageSeverity = "minor" | "moderate" | "severe";

export const CARDD_CLASSES: DamageClass[] = [
  "dent",
  "scratch",
  "crack",
  "glass_shatter",
  "lamp_broken",
  "tire_flat",
];

export const DAMAGE_CLASS_META: Record<
  DamageClass,
  { label: string; color: string; bgClass: string; defaultSeverity: DamageSeverity; description: string }
> = {
  dent: {
    label: "Dent",
    color: "#f59e0b",
    bgClass: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    defaultSeverity: "moderate",
    description: "Body panel deformation or impact depression",
  },
  scratch: {
    label: "Scratch",
    color: "#38bdf8",
    bgClass: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    defaultSeverity: "minor",
    description: "Surface paint abrasion or clear-coat scoring",
  },
  crack: {
    label: "Crack",
    color: "#fb923c",
    bgClass: "bg-orange-500/15 text-orange-300 border-orange-500/30",
    defaultSeverity: "moderate",
    description: "Bumper, trim, or body structural fracture",
  },
  glass_shatter: {
    label: "Glass Shatter",
    color: "#ef4444",
    bgClass: "bg-red-500/15 text-red-300 border-red-500/30",
    defaultSeverity: "severe",
    description: "Windshield or window glazing fracture/shatter",
  },
  lamp_broken: {
    label: "Lamp Broken",
    color: "#e11d48",
    bgClass: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    defaultSeverity: "severe",
    description: "Headlight, taillight, or fog lamp housing failure",
  },
  tire_flat: {
    label: "Tire Flat",
    color: "#a855f7",
    bgClass: "bg-purple-500/15 text-purple-300 border-purple-500/30",
    defaultSeverity: "severe",
    description: "Deflated tire or sidewall puncture hazard",
  },
};

export const SEVERITY_META: Record<
  DamageSeverity,
  { label: string; color: string; badgeClass: string }
> = {
  minor: {
    label: "Minor",
    color: "#38bdf8",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  },
  moderate: {
    label: "Moderate",
    color: "#f59e0b",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
  severe: {
    label: "Severe",
    color: "#ef4444",
    badgeClass: "bg-red-500/15 text-red-300 border-red-500/30",
  },
};

export const STATUS_META: Record<
  InspectionStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  pending_review: {
    label: "Pending Review",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    dotClass: "bg-amber-400",
  },
  approved: {
    label: "Approved",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    dotClass: "bg-emerald-400",
  },
  disputed: {
    label: "Disputed",
    badgeClass: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    dotClass: "bg-rose-400",
  },
};

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  created_at: string;
}

export interface Vehicle {
  id: string;
  plate_number: string;
  brand: string;
  model: string;
  year: number | null;
  color: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
}

export interface BoundingBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface DamageDetection {
  id: string;
  photo_id: string;
  inspection_id: string;
  damage_class: DamageClass;
  confidence: number;
  bbox: BoundingBox;
  severity: DamageSeverity;
  human_verified: boolean;
  human_rejected: boolean;
  override_notes: string | null;
  created_at: string;
}

export interface InspectionPhoto {
  id: string;
  inspection_id: string;
  angle: PhotoAngle;
  storage_path: string;
  model_version: string | null;
  inference_latency_ms: number | null;
  created_at: string;
  signed_url?: string;
  damage_detections?: DamageDetection[];
}

export interface Inspection {
  id: string;
  vehicle_id: string;
  inspector_id: string;
  inspection_type: InspectionType;
  status: InspectionStatus;
  odometer_km: number | null;
  notes: string | null;
  ai_summary: string | null;
  manager_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  vehicles?: Vehicle;
  profiles?: Pick<Profile, "id" | "email" | "full_name" | "role">;
  inspection_photos?: InspectionPhoto[];
  damage_detections?: DamageDetection[];
}

export interface PredictedDetection {
  damage_class: DamageClass;
  confidence: number;
  bbox: BoundingBox;
  severity: DamageSeverity;
  notes?: string;
}

export interface InspectPredictionResponse {
  model_version: string;
  inference_mode: "yolov8_fastapi" | "gemini_vision_fallback";
  inference_latency_ms: number;
  image_width: number;
  image_height: number;
  detection_count: number;
  detections: PredictedDetection[];
}
