import 'dart:typed_data';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:supabase_flutter/supabase_flutter.dart';
import '../config/app_config.dart';
import '../models/claimlens_models.dart';

class CapturedPhotoPayload {
  const CapturedPhotoPayload({
    required this.angle,
    required this.bytes,
    required this.filename,
    this.prediction,
  });

  final PhotoAngle angle;
  final Uint8List bytes;
  final String filename;
  final MlPredictResponse? prediction;
}

class SupabaseService {
  SupabaseService({SupabaseClient? client}) : _overrideClient = client;

  final SupabaseClient? _overrideClient;

  SupabaseClient get _client => _overrideClient ?? Supabase.instance.client;

  User? get currentUser => _client.auth.currentUser;

  Stream<AuthState> get authStateChanges => _client.auth.onAuthStateChange;

  Future<void> signInWithGoogle() async {
    await _client.auth.signInWithOAuth(
      OAuthProvider.google,
      redirectTo: kIsWeb ? null : AppConfig.oauthCallbackUrl,
    );
  }

  Future<AuthResponse> signInWithEmail({
    required String email,
    required String password,
  }) async {
    return _client.auth.signInWithPassword(
      email: email.trim(),
      password: password,
    );
  }

  Future<AuthResponse> signUpWithEmail({
    required String email,
    required String password,
    String? fullName,
  }) async {
    final trimmedName = fullName?.trim();
    return _client.auth.signUp(
      email: email.trim(),
      password: password,
      data: (trimmedName != null && trimmedName.isNotEmpty)
          ? {'full_name': trimmedName}
          : null,
    );
  }

  Future<void> signOut() async {
    await _client.auth.signOut();
  }

  Future<List<Vehicle>> fetchVehicles() async {
    final rows = await _client
        .from('vehicles')
        .select()
        .eq('is_active', true)
        .order('plate_number', ascending: true);

    return (rows as List)
        .map((e) => Vehicle.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList(growable: false);
  }

  Future<List<Inspection>> fetchMyInspections() async {
    final user = currentUser;
    if (user == null) return const [];

    final rows = await _client
        .from('inspections')
        .select(
          '*, vehicles(*), inspection_photos(*), damage_detections(*)',
        )
        .eq('inspector_id', user.id)
        .order('created_at', ascending: false);

    return (rows as List)
        .map((e) => Inspection.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList(growable: false);
  }

  Future<Inspection> fetchInspectionDetail(String inspectionId) async {
    final row = await _client
        .from('inspections')
        .select(
          '*, vehicles(*), inspection_photos(*), damage_detections(*)',
        )
        .eq('id', inspectionId)
        .single();

    final inspection = Inspection.fromJson(Map<String, dynamic>.from(row));

    final enrichedPhotos = <InspectionPhoto>[];
    for (final photo in inspection.photos) {
      String? signedUrl;
      if (photo.storagePath.isNotEmpty) {
        try {
          signedUrl = await _client.storage
              .from(AppConfig.storageBucket)
              .createSignedUrl(photo.storagePath, 3600);
        } catch (_) {
          signedUrl = null;
        }
      }
      enrichedPhotos.add(photo.copyWith(signedUrl: signedUrl));
    }

    return inspection.copyWith(photos: enrichedPhotos);
  }

  Future<String> submitInspection({
    required String vehicleId,
    required InspectionType inspectionType,
    int? odometerKm,
    String? notes,
    required List<CapturedPhotoPayload> photos,
  }) async {
    final user = currentUser;
    if (user == null) {
      throw StateError('You must be signed in to submit an inspection.');
    }
    if (photos.isEmpty) {
      throw ArgumentError('Capture at least one inspection photo.');
    }

    final insertedInspection = await _client
        .from('inspections')
        .insert({
          'vehicle_id': vehicleId,
          'inspector_id': user.id,
          'inspection_type': inspectionType.dbValue,
          'status': InspectionStatus.pendingReview.dbValue,
          'odometer_km': ?odometerKm,
          if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
        })
        .select('id')
        .single();

    final inspectionId = insertedInspection['id'].toString();
    final timestamp = DateTime.now().millisecondsSinceEpoch;

    for (final photo in photos) {
      final ext = photo.filename.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
      final contentType = ext == 'png' ? 'image/png' : 'image/jpeg';
      final storagePath =
          '${user.id}/$inspectionId/${photo.angle.dbValue}_$timestamp.$ext';

      await _client.storage.from(AppConfig.storageBucket).uploadBinary(
            storagePath,
            photo.bytes,
            fileOptions: FileOptions(
              contentType: contentType,
              upsert: true,
            ),
          );

      final insertedPhoto = await _client
          .from('inspection_photos')
          .insert({
            'inspection_id': inspectionId,
            'angle': photo.angle.dbValue,
            'storage_path': storagePath,
            'model_version': ?photo.prediction?.modelVersion,
            'inference_latency_ms': ?photo.prediction?.inferenceLatencyMs,
          })
          .select('id')
          .single();

      final photoId = insertedPhoto['id'].toString();
      final detections = photo.prediction?.detections ?? const [];
      if (detections.isNotEmpty) {
        final detectionRows = detections
            .map(
              (d) => d.toInsertJson(
                photoId: photoId,
                inspectionId: inspectionId,
              ),
            )
            .toList(growable: false);
        await _client.from('damage_detections').insert(detectionRows);
      }
    }

    return inspectionId;
  }
}
