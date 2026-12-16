import 'package:claimlens_mobile/models/claimlens_models.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('ClaimLens Model JSON Parsing', () {
    test('parses MlPredictResponse with pixel and normalized detections', () {
      final json = <String, dynamic>{
        'model_version': 'yolov8s-cardd-v1.pt',
        'inference_mode': 'yolov8',
        'inference_latency_ms': 142,
        'detection_count': 2,
        'detections': [
          {
            'damage_class': 'dent',
            'confidence': 0.9142,
            'bbox': {'x1': 120.5, 'y1': 80.0, 'x2': 340.2, 'y2': 215.7},
            'severity': 'moderate',
          },
          {
            'damage_class': 'glass_shatter',
            'confidence': '0.88',
            'bbox': {'x1': 0.1, 'y1': 0.2, 'x2': 0.45, 'y2': 0.6},
          },
        ],
      };

      final response = MlPredictResponse.fromJson(json);

      expect(response.modelVersion, 'yolov8s-cardd-v1.pt');
      expect(response.inferenceMode, 'yolov8');
      expect(response.inferenceLatencyMs, 142);
      expect(response.detections, hasLength(2));

      final first = response.detections[0];
      expect(first.damageClass, 'dent');
      expect(first.displayClass, 'Dent');
      expect(first.confidence, closeTo(0.9142, 0.0001));
      expect(first.bbox.isNormalized, isFalse);
      expect(first.severity, DamageSeverity.moderate);

      final second = response.detections[1];
      expect(second.damageClass, 'glass_shatter');
      expect(second.displayClass, 'Glass Shatter');
      expect(second.confidence, closeTo(0.88, 0.0001));
      expect(second.bbox.isNormalized, isTrue);
      // Derived automatically when omitted from payload
      expect(second.severity, DamageSeverity.severe);
    });

    test('parses nested Supabase Inspection with vehicle, photos, detections', () {
      final json = <String, dynamic>{
        'id': 'insp-123',
        'vehicle_id': 'veh-1',
        'inspector_id': 'user-9',
        'inspection_type': 'check_out',
        'status': 'disputed',
        'odometer_km': 32450,
        'notes': 'Customer reported parking lot scrape',
        'ai_summary': 'Severe rear bumper dent detected on check-out.',
        'manager_notes': 'Confirmed new damage vs check-in baseline.',
        'reviewed_at': '2026-12-16T08:15:00Z',
        'created_at': '2026-12-16T07:30:00Z',
        'vehicles': {
          'id': 'veh-1',
          'plate_number': 'B 1248 KLA',
          'brand': 'Toyota',
          'model': 'Avanza',
          'year': 2023,
          'color': 'Silver Metallic',
          'is_active': true,
        },
        'inspection_photos': [
          {
            'id': 'photo-1',
            'inspection_id': 'insp-123',
            'angle': 'rear',
            'storage_path': 'user-9/insp-123/rear_1.jpg',
            'model_version': 'yolov8s-cardd-v1',
            'inference_latency_ms': 118,
          },
        ],
        'damage_detections': [
          {
            'id': 'det-1',
            'photo_id': 'photo-1',
            'inspection_id': 'insp-123',
            'damage_class': 'scratch',
            'confidence': 0.84,
            'bbox': {'x1': 0.25, 'y1': 0.35, 'x2': 0.65, 'y2': 0.55},
            'severity': 'moderate',
            'human_verified': true,
            'human_rejected': false,
            'override_notes': 'Matches rear right quarter panel',
          },
        ],
      };

      final inspection = Inspection.fromJson(json);

      expect(inspection.id, 'insp-123');
      expect(inspection.inspectionType, InspectionType.checkOut);
      expect(inspection.status, InspectionStatus.disputed);
      expect(inspection.odometerKm, 32450);
      expect(inspection.vehicle?.plateNumber, 'B 1248 KLA');
      expect(inspection.vehicle?.displayName, 'Toyota Avanza (2023)');
      expect(inspection.aiSummary, contains('Severe rear bumper dent'));
      expect(inspection.photos, hasLength(1));
      expect(inspection.photos.first.angle, PhotoAngle.rear);
      expect(inspection.photos.first.detections, hasLength(1));
      expect(inspection.photos.first.detections.first.humanVerified, isTrue);
      expect(
        inspection.photos.first.detections.first.overrideNotes,
        'Matches rear right quarter panel',
      );
    });
  });
}
