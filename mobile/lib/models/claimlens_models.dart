import 'dart:math' as math;

enum InspectionType {
  checkIn('check_in', 'Check-In'),
  checkOut('check_out', 'Check-Out');

  const InspectionType(this.dbValue, this.label);
  final String dbValue;
  final String label;

  static InspectionType fromString(String? value) {
    return InspectionType.values.firstWhere(
      (e) => e.dbValue == value,
      orElse: () => InspectionType.checkIn,
    );
  }
}

enum InspectionStatus {
  pendingReview('pending_review', 'Pending Review'),
  approved('approved', 'Approved'),
  disputed('disputed', 'Disputed');

  const InspectionStatus(this.dbValue, this.label);
  final String dbValue;
  final String label;

  static InspectionStatus fromString(String? value) {
    return InspectionStatus.values.firstWhere(
      (e) => e.dbValue == value,
      orElse: () => InspectionStatus.pendingReview,
    );
  }
}

enum PhotoAngle {
  front('front', 'Front', 'Head-on bumper, hood & grille'),
  rear('rear', 'Rear', 'Tailgate, rear bumper & taillights'),
  left('left', 'Left Side', 'Driver-side doors, panels & wheels'),
  right('right', 'Right Side', 'Passenger-side doors, panels & wheels'),
  closeup('closeup', 'Close-Up', 'Any visible dent, scratch or glass mark');

  const PhotoAngle(this.dbValue, this.label, this.guideHint);
  final String dbValue;
  final String label;
  final String guideHint;

  static PhotoAngle fromString(String? value) {
    return PhotoAngle.values.firstWhere(
      (e) => e.dbValue == value,
      orElse: () => PhotoAngle.front,
    );
  }
}

enum DamageSeverity {
  minor('minor', 'Minor'),
  moderate('moderate', 'Moderate'),
  severe('severe', 'Severe');

  const DamageSeverity(this.dbValue, this.label);
  final String dbValue;
  final String label;

  static DamageSeverity fromString(String? value) {
    return DamageSeverity.values.firstWhere(
      (e) => e.dbValue == value?.toLowerCase(),
      orElse: () => DamageSeverity.minor,
    );
  }
}

double _toDouble(dynamic value, [double fallback = 0.0]) {
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value) ?? fallback;
  return fallback;
}

int? _toIntNullable(dynamic value) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value);
  return null;
}

class Vehicle {
  const Vehicle({
    required this.id,
    required this.plateNumber,
    required this.brand,
    required this.model,
    this.year,
    this.color,
    this.isActive = true,
    this.createdAt,
  });

  final String id;
  final String plateNumber;
  final String brand;
  final String model;
  final int? year;
  final String? color;
  final bool isActive;
  final DateTime? createdAt;

  String get displayName => '$brand $model${year != null ? ' ($year)' : ''}';

  factory Vehicle.fromJson(Map<String, dynamic> json) {
    return Vehicle(
      id: (json['id'] ?? '').toString(),
      plateNumber: (json['plate_number'] ?? '').toString(),
      brand: (json['brand'] ?? '').toString(),
      model: (json['model'] ?? '').toString(),
      year: _toIntNullable(json['year']),
      color: json['color']?.toString(),
      isActive: json['is_active'] is bool ? json['is_active'] as bool : true,
      createdAt: json['created_at'] != null
          ? DateTime.tryParse(json['created_at'].toString())
          : null,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'plate_number': plateNumber,
        'brand': brand,
        'model': model,
        'year': year,
        'color': color,
        'is_active': isActive,
        if (createdAt != null) 'created_at': createdAt!.toIso8601String(),
      };
}

class DamageBbox {
  const DamageBbox({
    required this.x1,
    required this.y1,
    required this.x2,
    required this.y2,
  });

  final double x1;
  final double y1;
  final double x2;
  final double y2;

  /// True when all coordinates are normalized into [0, 1].
  bool get isNormalized =>
      x1 >= 0 && y1 >= 0 && x2 <= 1.0 && y2 <= 1.0 && x2 > x1 && y2 > y1;

  double get width => math.max(0, x2 - x1);
  double get height => math.max(0, y2 - y1);

  factory DamageBbox.fromJson(Map<String, dynamic> json) {
    return DamageBbox(
      x1: _toDouble(json['x1']),
      y1: _toDouble(json['y1']),
      x2: _toDouble(json['x2']),
      y2: _toDouble(json['y2']),
    );
  }

  Map<String, dynamic> toJson() => {
        'x1': x1,
        'y1': y1,
        'x2': x2,
        'y2': y2,
      };
}

class DamageDetection {
  const DamageDetection({
    this.id,
    this.photoId,
    this.inspectionId,
    required this.damageClass,
    required this.confidence,
    required this.bbox,
    required this.severity,
    this.humanVerified = false,
    this.humanRejected = false,
    this.overrideNotes,
  });

  final String? id;
  final String? photoId;
  final String? inspectionId;
  final String damageClass;
  final double confidence;
  final DamageBbox bbox;
  final DamageSeverity severity;
  final bool humanVerified;
  final bool humanRejected;
  final String? overrideNotes;

  String get displayClass {
    return damageClass
        .split('_')
        .map((w) => w.isEmpty ? '' : '${w[0].toUpperCase()}${w.substring(1)}')
        .join(' ');
  }

  static DamageSeverity inferSeverity(String damageClass, DamageBbox bbox) {
    if (damageClass == 'glass_shatter' || damageClass == 'tire_flat') {
      return DamageSeverity.severe;
    }
    if (damageClass == 'lamp_broken') {
      return DamageSeverity.moderate;
    }
    if (bbox.isNormalized) {
      final area = bbox.width * bbox.height;
      if (area >= 0.12) return DamageSeverity.severe;
      if (area >= 0.04) return DamageSeverity.moderate;
    }
    return DamageSeverity.minor;
  }

  factory DamageDetection.fromJson(Map<String, dynamic> json) {
    final damageClass = (json['damage_class'] ?? 'scratch').toString();
    final rawBbox = json['bbox'];
    final bbox = rawBbox is Map<String, dynamic>
        ? DamageBbox.fromJson(rawBbox)
        : rawBbox is Map
            ? DamageBbox.fromJson(Map<String, dynamic>.from(rawBbox))
            : const DamageBbox(x1: 0, y1: 0, x2: 0, y2: 0);

    final severityRaw = json['severity']?.toString();
    final severity = severityRaw != null && severityRaw.isNotEmpty
        ? DamageSeverity.fromString(severityRaw)
        : inferSeverity(damageClass, bbox);

    return DamageDetection(
      id: json['id']?.toString(),
      photoId: json['photo_id']?.toString(),
      inspectionId: json['inspection_id']?.toString(),
      damageClass: damageClass,
      confidence: _toDouble(json['confidence']).clamp(0.0, 1.0),
      bbox: bbox,
      severity: severity,
      humanVerified: json['human_verified'] == true,
      humanRejected: json['human_rejected'] == true,
      overrideNotes: json['override_notes']?.toString(),
    );
  }

  Map<String, dynamic> toInsertJson({
    required String photoId,
    required String inspectionId,
  }) =>
      {
        'photo_id': photoId,
        'inspection_id': inspectionId,
        'damage_class': damageClass,
        'confidence': double.parse(confidence.toStringAsFixed(4)),
        'bbox': bbox.toJson(),
        'severity': severity.dbValue,
      };
}

class MlPredictResponse {
  const MlPredictResponse({
    required this.modelVersion,
    required this.inferenceLatencyMs,
    required this.detections,
    this.inferenceMode,
    this.imageWidth,
    this.imageHeight,
  });

  final String modelVersion;
  final String? inferenceMode;
  final int inferenceLatencyMs;
  final double? imageWidth;
  final double? imageHeight;
  final List<DamageDetection> detections;

  factory MlPredictResponse.fromJson(Map<String, dynamic> json) {
    final rawDetections = json['detections'];
    final list = <DamageDetection>[];
    if (rawDetections is List) {
      for (final item in rawDetections) {
        if (item is Map<String, dynamic>) {
          list.add(DamageDetection.fromJson(item));
        } else if (item is Map) {
          list.add(DamageDetection.fromJson(Map<String, dynamic>.from(item)));
        }
      }
    }

    return MlPredictResponse(
      modelVersion: (json['model_version'] ?? 'unknown').toString(),
      inferenceMode: json['inference_mode']?.toString(),
      inferenceLatencyMs: _toIntNullable(json['inference_latency_ms']) ?? 0,
      imageWidth: json['image_width'] != null
          ? _toDouble(json['image_width'])
          : null,
      imageHeight: json['image_height'] != null
          ? _toDouble(json['image_height'])
          : null,
      detections: list,
    );
  }
}

class InspectionPhoto {
  const InspectionPhoto({
    required this.id,
    required this.inspectionId,
    required this.angle,
    required this.storagePath,
    this.modelVersion,
    this.inferenceLatencyMs,
    this.createdAt,
    this.signedUrl,
    this.detections = const [],
  });

  final String id;
  final String inspectionId;
  final PhotoAngle angle;
  final String storagePath;
  final String? modelVersion;
  final int? inferenceLatencyMs;
  final DateTime? createdAt;
  final String? signedUrl;
  final List<DamageDetection> detections;

  InspectionPhoto copyWith({
    String? signedUrl,
    List<DamageDetection>? detections,
  }) {
    return InspectionPhoto(
      id: id,
      inspectionId: inspectionId,
      angle: angle,
      storagePath: storagePath,
      modelVersion: modelVersion,
      inferenceLatencyMs: inferenceLatencyMs,
      createdAt: createdAt,
      signedUrl: signedUrl ?? this.signedUrl,
      detections: detections ?? this.detections,
    );
  }

  factory InspectionPhoto.fromJson(
    Map<String, dynamic> json, {
    List<DamageDetection> detections = const [],
    String? signedUrl,
  }) {
    return InspectionPhoto(
      id: (json['id'] ?? '').toString(),
      inspectionId: (json['inspection_id'] ?? '').toString(),
      angle: PhotoAngle.fromString(json['angle']?.toString()),
      storagePath: (json['storage_path'] ?? '').toString(),
      modelVersion: json['model_version']?.toString(),
      inferenceLatencyMs: _toIntNullable(json['inference_latency_ms']),
      createdAt: json['created_at'] != null
          ? DateTime.tryParse(json['created_at'].toString())
          : null,
      signedUrl: signedUrl,
      detections: detections,
    );
  }
}

class Inspection {
  const Inspection({
    required this.id,
    required this.vehicleId,
    required this.inspectorId,
    required this.inspectionType,
    required this.status,
    this.odometerKm,
    this.notes,
    this.aiSummary,
    this.managerNotes,
    this.reviewedBy,
    this.reviewedAt,
    this.createdAt,
    this.vehicle,
    this.photos = const [],
    this.detections = const [],
  });

  final String id;
  final String vehicleId;
  final String inspectorId;
  final InspectionType inspectionType;
  final InspectionStatus status;
  final int? odometerKm;
  final String? notes;
  final String? aiSummary;
  final String? managerNotes;
  final String? reviewedBy;
  final DateTime? reviewedAt;
  final DateTime? createdAt;
  final Vehicle? vehicle;
  final List<InspectionPhoto> photos;
  final List<DamageDetection> detections;

  Inspection copyWith({
    Vehicle? vehicle,
    List<InspectionPhoto>? photos,
    List<DamageDetection>? detections,
  }) {
    return Inspection(
      id: id,
      vehicleId: vehicleId,
      inspectorId: inspectorId,
      inspectionType: inspectionType,
      status: status,
      odometerKm: odometerKm,
      notes: notes,
      aiSummary: aiSummary,
      managerNotes: managerNotes,
      reviewedBy: reviewedBy,
      reviewedAt: reviewedAt,
      createdAt: createdAt,
      vehicle: vehicle ?? this.vehicle,
      photos: photos ?? this.photos,
      detections: detections ?? this.detections,
    );
  }

  factory Inspection.fromJson(Map<String, dynamic> json) {
    final rawVehicle = json['vehicles'] ?? json['vehicle'];
    final vehicle = rawVehicle is Map<String, dynamic>
        ? Vehicle.fromJson(rawVehicle)
        : rawVehicle is Map
            ? Vehicle.fromJson(Map<String, dynamic>.from(rawVehicle))
            : null;

    final rawDetections = json['damage_detections'];
    final allDetections = <DamageDetection>[];
    if (rawDetections is List) {
      for (final d in rawDetections) {
        if (d is Map) {
          allDetections.add(
            DamageDetection.fromJson(Map<String, dynamic>.from(d)),
          );
        }
      }
    }

    final rawPhotos = json['inspection_photos'];
    final photos = <InspectionPhoto>[];
    if (rawPhotos is List) {
      for (final p in rawPhotos) {
        if (p is Map) {
          final pMap = Map<String, dynamic>.from(p);
          final photoId = (pMap['id'] ?? '').toString();
          final photoDetections = allDetections
              .where((d) => d.photoId == photoId)
              .toList(growable: false);
          photos.add(
            InspectionPhoto.fromJson(pMap, detections: photoDetections),
          );
        }
      }
    }

    return Inspection(
      id: (json['id'] ?? '').toString(),
      vehicleId: (json['vehicle_id'] ?? '').toString(),
      inspectorId: (json['inspector_id'] ?? '').toString(),
      inspectionType: InspectionType.fromString(
        json['inspection_type']?.toString(),
      ),
      status: InspectionStatus.fromString(json['status']?.toString()),
      odometerKm: _toIntNullable(json['odometer_km']),
      notes: json['notes']?.toString(),
      aiSummary: json['ai_summary']?.toString(),
      managerNotes: json['manager_notes']?.toString(),
      reviewedBy: json['reviewed_by']?.toString(),
      reviewedAt: json['reviewed_at'] != null
          ? DateTime.tryParse(json['reviewed_at'].toString())
          : null,
      createdAt: json['created_at'] != null
          ? DateTime.tryParse(json['created_at'].toString())
          : null,
      vehicle: vehicle,
      photos: photos,
      detections: allDetections,
    );
  }
}
