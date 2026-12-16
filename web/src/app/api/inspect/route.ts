import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { getImageDimensions } from "@/lib/image-dimensions";
import {
  CARDD_CLASSES,
  DAMAGE_CLASS_META,
  type DamageClass,
  type DamageSeverity,
  type InspectPredictionResponse,
  type PredictedDetection,
} from "@/types/claimlens";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function inferSeverity(
  damageClass: DamageClass,
  confidence: number,
  areaRatio: number
): DamageSeverity {
  if (
    damageClass === "glass_shatter" ||
    damageClass === "lamp_broken" ||
    damageClass === "tire_flat"
  ) {
    return confidence >= 0.45 ? "severe" : "moderate";
  }
  if (areaRatio >= 0.08 || confidence >= 0.85) {
    return "moderate";
  }
  return DAMAGE_CLASS_META[damageClass]?.defaultSeverity ?? "minor";
}

function normalizeDamageClass(raw: string): DamageClass {
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if ((CARDD_CLASSES as string[]).includes(cleaned)) {
    return cleaned as DamageClass;
  }
  if (cleaned.includes("glass") || cleaned.includes("windshield")) {
    return "glass_shatter";
  }
  if (cleaned.includes("lamp") || cleaned.includes("light")) {
    return "lamp_broken";
  }
  if (cleaned.includes("tire") || cleaned.includes("tyre") || cleaned.includes("wheel")) {
    return "tire_flat";
  }
  if (cleaned.includes("crack")) return "crack";
  if (cleaned.includes("dent")) return "dent";
  return "scratch";
}

function normalizeSeverity(raw: string | undefined, cls: DamageClass): DamageSeverity {
  if (raw === "minor" || raw === "moderate" || raw === "severe") return raw;
  return DAMAGE_CLASS_META[cls].defaultSeverity;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  const startTime = Date.now();

  try {
    let imageBytes: Uint8Array | null = null;
    let mimeType = "image/jpeg";
    let fileName = "inspection.jpg";

    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { error: "Missing 'file' field in multipart/form-data payload." },
          { status: 400, headers: CORS_HEADERS }
        );
      }
      if (file.type && !file.type.startsWith("image/")) {
        return NextResponse.json(
          { error: "Uploaded file must be an image." },
          { status: 400, headers: CORS_HEADERS }
        );
      }
      mimeType = file.type || "image/jpeg";
      fileName = file.name || "inspection.jpg";
      const arrayBuffer = await file.arrayBuffer();
      imageBytes = new Uint8Array(arrayBuffer);
    } else if (contentType.includes("application/json")) {
      const body = (await req.json()) as {
        image_base64?: string;
        mime_type?: string;
      };
      if (!body.image_base64) {
        return NextResponse.json(
          { error: "Missing 'image_base64' in JSON payload." },
          { status: 400, headers: CORS_HEADERS }
        );
      }
      const stripped = body.image_base64.replace(/^data:image\/[a-zA-Z+]+;base64,/, "");
      imageBytes = Uint8Array.from(Buffer.from(stripped, "base64"));
      mimeType = body.mime_type || "image/jpeg";
    } else {
      return NextResponse.json(
        { error: "Unsupported Content-Type. Use multipart/form-data or application/json." },
        { status: 415, headers: CORS_HEADERS }
      );
    }

    if (!imageBytes || imageBytes.length === 0) {
      return NextResponse.json(
        { error: "Uploaded image is empty." },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const dims = getImageDimensions(imageBytes) ?? { width: 1000, height: 1000 };

    // 1. Try local/remote FastAPI YOLOv8 service if configured
    const mlServiceUrl = process.env.ML_SERVICE_URL?.trim();
    if (mlServiceUrl) {
      try {
        const endpoint = `${mlServiceUrl.replace(/\/$/, "")}/predict`;
        const forwardForm = new FormData();
        const blob = new Blob([Buffer.from(imageBytes)], { type: mimeType });
        forwardForm.append("file", blob, fileName);

        const upstreamRes = await fetch(endpoint, {
          method: "POST",
          body: forwardForm,
          signal: AbortSignal.timeout(7000),
        });

        if (upstreamRes.ok) {
          const upstream = (await upstreamRes.json()) as {
            model_version?: string;
            inference_latency_ms?: number;
            detections?: Array<{
              damage_class: string;
              confidence: number;
              bbox: { x1: number; y1: number; x2: number; y2: number };
              severity?: DamageSeverity;
            }>;
          };

          const imageArea = Math.max(1, dims.width * dims.height);
          const detections: PredictedDetection[] = (upstream.detections ?? []).map((det) => {
            const cls = normalizeDamageClass(det.damage_class);
            const boxArea = Math.max(
              0,
              (det.bbox.x2 - det.bbox.x1) * (det.bbox.y2 - det.bbox.y1)
            );
            return {
              damage_class: cls,
              confidence: Number(Number(det.confidence).toFixed(4)),
              bbox: {
                x1: Number(det.bbox.x1.toFixed(2)),
                y1: Number(det.bbox.y1.toFixed(2)),
                x2: Number(det.bbox.x2.toFixed(2)),
                y2: Number(det.bbox.y2.toFixed(2)),
              },
              severity: det.severity
                ? normalizeSeverity(det.severity, cls)
                : inferSeverity(cls, det.confidence, boxArea / imageArea),
            };
          });

          const payload: InspectPredictionResponse = {
            model_version: upstream.model_version ?? "yolov8s-cardd",
            inference_mode: "yolov8_fastapi",
            inference_latency_ms:
              upstream.inference_latency_ms ?? Date.now() - startTime,
            image_width: dims.width,
            image_height: dims.height,
            detection_count: detections.length,
            detections,
          };

          return NextResponse.json(payload, { headers: CORS_HEADERS });
        }
      } catch {
        // ML_SERVICE_URL unreachable or timed out; fall through to Gemini Vision fallback
      }
    }

    // 2. Graceful cloud fallback: Gemini Vision structured CarDD damage detection
    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (!geminiApiKey) {
      return NextResponse.json(
        {
          error:
            "Neither ML_SERVICE_URL is reachable nor GEMINI_API_KEY is configured on the server.",
        },
        { status: 503, headers: CORS_HEADERS }
      );
    }

    const ai = new GoogleGenAI({ apiKey: geminiApiKey });
    const base64Data = Buffer.from(imageBytes).toString("base64");

    const prompt = [
      "You are ClaimLens, an automotive vehicle damage detector trained on the CarDD 6-class taxonomy.",
      "Inspect the attached vehicle photo carefully and detect ONLY genuine visible exterior damages belonging to these 6 classes:",
      "- dent (body panel deformation or impact depression)",
      "- scratch (surface paint abrasion or scuffing)",
      "- crack (bumper, panel, or trim fracture)",
      "- glass_shatter (windshield or window crack/shatter)",
      "- lamp_broken (damaged or broken headlight/taillight/fog lamp)",
      "- tire_flat (visibly flat or punctured tire)",
      "If the vehicle appears clean and undamaged, return an empty detections array [].",
      "For each detected damage, output normalized bounding box coordinates [ymin, xmin, ymax, xmax] on a 0 to 1000 scale, confidence (0.0 to 1.0), severity (minor, moderate, severe), and a concise note.",
    ].join("\n");

    const geminiStart = Date.now();
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
          ],
        },
      ],
      config: {
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  damage_class: {
                    type: Type.STRING,
                    enum: CARDD_CLASSES,
                  },
                  confidence: {
                    type: Type.NUMBER,
                  },
                  severity: {
                    type: Type.STRING,
                    enum: ["minor", "moderate", "severe"],
                  },
                  box_2d: {
                    type: Type.ARRAY,
                    items: { type: Type.NUMBER },
                  },
                  notes: {
                    type: Type.STRING,
                  },
                },
                required: ["damage_class", "confidence", "severity", "box_2d"],
              },
            },
          },
          required: ["detections"],
        },
      },
    });

    const latencyMs = Date.now() - geminiStart;
    const rawText = response.text || '{"detections":[]}';
    const parsed = JSON.parse(rawText) as {
      detections?: Array<{
        damage_class: string;
        confidence: number;
        severity?: string;
        box_2d?: number[];
        notes?: string;
      }>;
    };

    const detections: PredictedDetection[] = (parsed.detections ?? [])
      .filter((d) => Array.isArray(d.box_2d) && d.box_2d.length === 4)
      .map((d) => {
        const [ymin, xmin, ymax, xmax] = d.box_2d!;
        const clamp = (val: number, max: number) =>
          Math.max(0, Math.min(max, Number(val.toFixed(2))));

        const x1 = clamp((xmin / 1000) * dims.width, dims.width);
        const y1 = clamp((ymin / 1000) * dims.height, dims.height);
        const x2 = clamp((xmax / 1000) * dims.width, dims.width);
        const y2 = clamp((ymax / 1000) * dims.height, dims.height);

        const cls = normalizeDamageClass(d.damage_class);
        const conf = Math.max(0, Math.min(1, Number(d.confidence ?? 0.75)));

        return {
          damage_class: cls,
          confidence: Number(conf.toFixed(4)),
          bbox: {
            x1: Math.min(x1, x2),
            y1: Math.min(y1, y2),
            x2: Math.max(x1, x2),
            y2: Math.max(y1, y2),
          },
          severity: normalizeSeverity(d.severity, cls),
          notes: d.notes,
        };
      });

    const payload: InspectPredictionResponse = {
      model_version: "gemini-3.5-flash-lite-vision",
      inference_mode: "gemini_vision_fallback",
      inference_latency_ms: latencyMs,
      image_width: dims.width,
      image_height: dims.height,
      detection_count: detections.length,
      detections,
    };

    return NextResponse.json(payload, { headers: CORS_HEADERS });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Inspection inference failed";
    return NextResponse.json({ error: message }, { status: 500, headers: CORS_HEADERS });
  }
}
