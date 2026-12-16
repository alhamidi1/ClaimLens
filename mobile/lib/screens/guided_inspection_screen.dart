import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../config/app_config.dart';
import '../models/claimlens_models.dart';
import '../services/ml_service.dart';
import '../services/supabase_service.dart';
import '../theme/app_theme.dart';
import '../widgets/bbox_overlay.dart';
import '../widgets/endpoint_settings_dialog.dart';

class _SlotState {
  _SlotState({required this.angle});

  final PhotoAngle angle;
  Uint8List? bytes;
  String filename = 'photo.jpg';
  bool analyzing = false;
  MlPredictResponse? prediction;
  String? mlError;

  bool get hasPhoto => bytes != null;
}

class GuidedInspectionScreen extends StatefulWidget {
  const GuidedInspectionScreen({
    super.key,
    required this.vehicles,
    this.initialVehicle,
    required this.supabaseService,
    required this.mlService,
    required this.endpointStore,
  });

  final List<Vehicle> vehicles;
  final Vehicle? initialVehicle;
  final SupabaseService supabaseService;
  final MlService mlService;
  final EndpointStore endpointStore;

  @override
  State<GuidedInspectionScreen> createState() => _GuidedInspectionScreenState();
}

class _GuidedInspectionScreenState extends State<GuidedInspectionScreen> {
  final _picker = ImagePicker();
  final _odometerController = TextEditingController();
  final _notesController = TextEditingController();

  late Vehicle _selectedVehicle;
  InspectionType _inspectionType = InspectionType.checkIn;
  late final List<_SlotState> _slots;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _selectedVehicle = widget.initialVehicle ?? widget.vehicles.first;
    _slots = PhotoAngle.values
        .map((angle) => _SlotState(angle: angle))
        .toList(growable: false);
  }

  @override
  void dispose() {
    _odometerController.dispose();
    _notesController.dispose();
    super.dispose();
  }

  Future<void> _pickAndAnalyze(_SlotState slot, ImageSource source) async {
    XFile? picked;
    try {
      picked = await _picker.pickImage(
        source: source,
        maxWidth: 1600,
        imageQuality: 85,
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Could not open image source: $e'),
          behavior: SnackBarBehavior.floating,
        ),
      );
      return;
    }

    if (picked == null) return;
    final bytes = await picked.readAsBytes();
    final filename = picked.name.isEmpty
        ? '${slot.angle.dbValue}.jpg'
        : picked.name;

    setState(() {
      slot.bytes = bytes;
      slot.filename = filename;
      slot.prediction = null;
      slot.mlError = null;
    });

    await _runInference(slot);
  }

  Future<void> _runInference(_SlotState slot) async {
    if (slot.bytes == null) return;
    setState(() {
      slot.analyzing = true;
      slot.mlError = null;
    });

    try {
      final result = await widget.mlService.predictDamage(
        imageBytes: slot.bytes!,
        filename: slot.filename,
        endpointUrl: widget.endpointStore.endpointUrl,
      );
      if (!mounted) return;
      setState(() {
        slot.prediction = result;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        slot.mlError = e.toString();
      });
    } finally {
      if (mounted) {
        setState(() {
          slot.analyzing = false;
        });
      }
    }
  }

  Future<void> _submit() async {
    final captured = _slots.where((s) => s.hasPhoto).toList(growable: false);
    if (captured.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Capture at least one guided photo before submitting.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
      return;
    }

    final anyAnalyzing = _slots.any((s) => s.analyzing);
    if (anyAnalyzing) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Wait for AI damage inference to finish first.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
      return;
    }

    setState(() => _submitting = true);
    try {
      final odometer = int.tryParse(_odometerController.text.trim());
      final payloads = captured
          .map(
            (s) => CapturedPhotoPayload(
              angle: s.angle,
              bytes: s.bytes!,
              filename: s.filename,
              prediction: s.prediction,
            ),
          )
          .toList(growable: false);

      final inspectionId = await widget.supabaseService.submitInspection(
        vehicleId: _selectedVehicle.id,
        inspectionType: _inspectionType,
        odometerKm: odometer,
        notes: _notesController.text,
        photos: payloads,
      );

      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Inspection & detections synced to ClaimLens!'),
          behavior: SnackBarBehavior.floating,
        ),
      );
      Navigator.of(context).pop(inspectionId);
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Submission failed: $e'),
          backgroundColor: AppTheme.disputedFg,
          behavior: SnackBarBehavior.floating,
        ),
      );
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final capturedCount = _slots.where((s) => s.hasPhoto).length;
    final totalDetections = _slots.fold<int>(
      0,
      (sum, s) => sum + (s.prediction?.detections.length ?? 0),
    );

    return Scaffold(
      appBar: AppBar(
        title: const Text('Guided Walkaround'),
        actions: [
          IconButton(
            tooltip: 'ML Endpoint Settings',
            icon: const Icon(Icons.tune_rounded),
            onPressed: () =>
                EndpointSettingsDialog.show(context, widget.endpointStore),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 110),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    '1. Vehicle & Session Details',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<Vehicle>(
                    initialValue: _selectedVehicle,
                    isExpanded: true,
                    decoration: const InputDecoration(
                      labelText: 'Fleet Vehicle',
                      prefixIcon: Icon(Icons.directions_car_outlined),
                    ),
                    items: widget.vehicles
                        .map(
                          (v) => DropdownMenuItem<Vehicle>(
                            value: v,
                            child: Text(
                              '${v.plateNumber} — ${v.brand} ${v.model}',
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        )
                        .toList(),
                    onChanged: (v) {
                      if (v != null) setState(() => _selectedVehicle = v);
                    },
                  ),
                  const SizedBox(height: 12),
                  SizedBox(
                    width: double.infinity,
                    child: SegmentedButton<InspectionType>(
                      segments: InspectionType.values
                          .map(
                            (t) => ButtonSegment<InspectionType>(
                              value: t,
                              label: Text(t.label),
                              icon: Icon(
                                t == InspectionType.checkIn
                                    ? Icons.login_rounded
                                    : Icons.logout_rounded,
                              ),
                            ),
                          )
                          .toList(),
                      selected: {_inspectionType},
                      onSelectionChanged: (val) {
                        setState(() => _inspectionType = val.first);
                      },
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _odometerController,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      labelText: 'Odometer (km)',
                      hintText: 'e.g. 24500',
                      prefixIcon: Icon(Icons.speed_rounded),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _notesController,
                    maxLines: 2,
                    decoration: const InputDecoration(
                      labelText: 'Field Agent Notes (optional)',
                      hintText: 'Any pre-existing remarks or renter context',
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 18),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                '2. Guided 5-Angle Capture',
                style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
              ),
              Text(
                '$capturedCount / 5 captured',
                style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w700,
                  color: AppTheme.teal,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          ClipRRect(
            borderRadius: BorderRadius.circular(999),
            child: LinearProgressIndicator(
              value: capturedCount / 5.0,
              minHeight: 7,
              backgroundColor: AppTheme.border,
              color: AppTheme.teal,
            ),
          ),
          const SizedBox(height: 14),
          ..._slots.map(
            (slot) => Padding(
              padding: const EdgeInsets.only(bottom: 14),
              child: _AngleCaptureCard(
                slot: slot,
                onCamera: () => _pickAndAnalyze(slot, ImageSource.camera),
                onGallery: () => _pickAndAnalyze(slot, ImageSource.gallery),
                onRetryAi: () => _runInference(slot),
                onClear: () {
                  setState(() {
                    slot.bytes = null;
                    slot.prediction = null;
                    slot.mlError = null;
                  });
                },
              ),
            ),
          ),
        ],
      ),
      bottomNavigationBar: SafeArea(
        child: Container(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
          decoration: const BoxDecoration(
            color: Colors.white,
            border: Border(top: BorderSide(color: AppTheme.border)),
          ),
          child: ElevatedButton.icon(
            onPressed: _submitting ? null : _submit,
            icon: _submitting
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: Colors.white,
                    ),
                  )
                : const Icon(Icons.cloud_upload_rounded),
            label: Text(
              _submitting
                  ? 'Uploading to Supabase...'
                  : 'Submit ($capturedCount photos, $totalDetections damages)',
            ),
          ),
        ),
      ),
    );
  }
}

class _AngleCaptureCard extends StatelessWidget {
  const _AngleCaptureCard({
    required this.slot,
    required this.onCamera,
    required this.onGallery,
    required this.onRetryAi,
    required this.onClear,
  });

  final _SlotState slot;
  final VoidCallback onCamera;
  final VoidCallback onGallery;
  final VoidCallback onRetryAi;
  final VoidCallback onClear;

  @override
  Widget build(BuildContext context) {
    final detections = slot.prediction?.detections ?? const <DamageDetection>[];

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 9,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: slot.hasPhoto
                        ? AppTheme.approvedBg
                        : const Color(0xFFF1F5F9),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    slot.angle.label.toUpperCase(),
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                      color: slot.hasPhoto
                          ? AppTheme.approvedFg
                          : AppTheme.slate,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    slot.angle.guideHint,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppTheme.mutedSlate,
                    ),
                  ),
                ),
                if (slot.hasPhoto)
                  IconButton(
                    tooltip: 'Remove photo',
                    visualDensity: VisualDensity.compact,
                    onPressed: onClear,
                    icon: const Icon(Icons.close_rounded, size: 18),
                  ),
              ],
            ),
            const SizedBox(height: 10),
            if (slot.hasPhoto) ...[
              Stack(
                children: [
                  DetectedPhotoPreview(
                    imageBytes: slot.bytes,
                    detections: detections,
                    bboxSpaceSize: (slot.prediction?.imageWidth != null &&
                            slot.prediction?.imageHeight != null)
                        ? Size(
                            slot.prediction!.imageWidth!,
                            slot.prediction!.imageHeight!,
                          )
                        : null,
                  ),
                  if (slot.analyzing)
                    Positioned.fill(
                      child: Container(
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.52),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: const Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            CircularProgressIndicator(color: Colors.white),
                            SizedBox(height: 10),
                            Text(
                              'Running AI damage scan...',
                              style: TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 10),
              if (slot.mlError != null)
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: AppTheme.pendingBg,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.warning_amber_rounded,
                        size: 18,
                        color: AppTheme.pendingFg,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          slot.mlError!,
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppTheme.pendingFg,
                          ),
                        ),
                      ),
                      TextButton(
                        onPressed: onRetryAi,
                        child: const Text('Retry AI'),
                      ),
                    ],
                  ),
                )
              else if (slot.prediction != null) ...[
                Row(
                  children: [
                    Icon(
                      detections.isEmpty
                          ? Icons.check_circle_outline_rounded
                          : Icons.center_focus_strong_rounded,
                      size: 16,
                      color: detections.isEmpty
                          ? AppTheme.approvedFg
                          : AppTheme.teal,
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        detections.isEmpty
                            ? 'No damage detected (${slot.prediction!.modelVersion})'
                            : '${detections.length} damage(s) • ${slot.prediction!.modelVersion} (${slot.prediction!.inferenceLatencyMs} ms)',
                        style: const TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                    TextButton(
                      onPressed: slot.analyzing ? null : onRetryAi,
                      child: const Text('Re-scan'),
                    ),
                  ],
                ),
                if (detections.isNotEmpty)
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: detections
                        .map(
                          (d) => Chip(
                            visualDensity: VisualDensity.compact,
                            side: BorderSide(
                              color: AppTheme.severityColor(d.severity)
                                  .withValues(alpha: 0.5),
                            ),
                            backgroundColor: AppTheme.severityColor(d.severity)
                                .withValues(alpha: 0.08),
                            label: Text(
                              '${d.displayClass} ${(d.confidence * 100).round()}% • ${d.severity.label}',
                              style: const TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        )
                        .toList(),
                  ),
              ],
            ] else
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: onCamera,
                      icon: const Icon(Icons.camera_alt_outlined, size: 18),
                      label: const Text('Camera'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: onGallery,
                      icon: const Icon(Icons.photo_outlined, size: 18),
                      label: const Text('Gallery'),
                    ),
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}
