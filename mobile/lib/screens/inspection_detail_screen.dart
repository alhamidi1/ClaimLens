import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../models/claimlens_models.dart';
import '../services/supabase_service.dart';
import '../theme/app_theme.dart';
import '../widgets/bbox_overlay.dart';

class InspectionDetailScreen extends StatefulWidget {
  const InspectionDetailScreen({
    super.key,
    required this.inspectionId,
    required this.supabaseService,
  });

  final String inspectionId;
  final SupabaseService supabaseService;

  @override
  State<InspectionDetailScreen> createState() => _InspectionDetailScreenState();
}

class _InspectionDetailScreenState extends State<InspectionDetailScreen> {
  bool _loading = true;
  String? _error;
  Inspection? _inspection;

  @override
  void initState() {
    super.initState();
    _loadDetail();
  }

  Future<void> _loadDetail() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final detail = await widget.supabaseService
          .fetchInspectionDetail(widget.inspectionId);
      if (!mounted) return;
      setState(() => _inspection = detail);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = 'Failed to load inspection: $e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final inspection = _inspection;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          inspection?.vehicle?.plateNumber ?? 'Inspection Detail',
        ),
        actions: [
          IconButton(
            tooltip: 'Sync latest review',
            onPressed: _loadDetail,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _loadDetail,
        child: _loading && inspection == null
            ? const Center(child: CircularProgressIndicator())
            : _error != null && inspection == null
                ? ListView(
                    padding: const EdgeInsets.all(24),
                    children: [
                      Text(
                        _error!,
                        style: const TextStyle(color: AppTheme.disputedFg),
                      ),
                      const SizedBox(height: 12),
                      ElevatedButton(
                        onPressed: _loadDetail,
                        child: const Text('Retry'),
                      ),
                    ],
                  )
                : _buildContent(inspection!),
      ),
    );
  }

  Widget _buildContent(Inspection inspection) {
    final createdText = inspection.createdAt != null
        ? DateFormat('dd MMM yyyy, HH:mm').format(inspection.createdAt!.toLocal())
        : '—';
    final reviewedText = inspection.reviewedAt != null
        ? DateFormat('dd MMM yyyy, HH:mm')
            .format(inspection.reviewedAt!.toLocal())
        : null;

    final verifiedCount =
        inspection.detections.where((d) => d.humanVerified).length;
    final rejectedCount =
        inspection.detections.where((d) => d.humanRejected).length;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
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
                        color: AppTheme.navy,
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Text(
                        inspection.vehicle?.plateNumber ?? 'Vehicle',
                        style: const TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w700,
                          fontSize: 12,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      inspection.inspectionType.label,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        color: AppTheme.slate,
                      ),
                    ),
                    const Spacer(),
                    StatusPill(status: inspection.status),
                  ],
                ),
                const SizedBox(height: 10),
                Text(
                  inspection.vehicle?.displayName ?? 'Fleet Unit',
                  style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 16,
                  runSpacing: 6,
                  children: [
                    Text(
                      'Captured: $createdText',
                      style: const TextStyle(
                        fontSize: 12.5,
                        color: AppTheme.mutedSlate,
                      ),
                    ),
                    if (inspection.odometerKm != null)
                      Text(
                        'Odometer: ${NumberFormat('#,###').format(inspection.odometerKm)} km',
                        style: const TextStyle(
                          fontSize: 12.5,
                          color: AppTheme.mutedSlate,
                        ),
                      ),
                  ],
                ),
                if (inspection.notes != null &&
                    inspection.notes!.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Text(
                    'Agent Notes: ${inspection.notes}',
                    style: const TextStyle(fontSize: 13),
                  ),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: 14),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(
                  children: [
                    Icon(
                      Icons.auto_awesome_rounded,
                      size: 18,
                      color: AppTheme.teal,
                    ),
                    SizedBox(width: 8),
                    Text(
                      'Gemini AI Claim Summary',
                      style: TextStyle(
                        fontSize: 14.5,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  (inspection.aiSummary != null &&
                          inspection.aiSummary!.trim().isNotEmpty)
                      ? inspection.aiSummary!
                      : 'Pending manager generation on the ClaimLens Web Dashboard. Pull down to sync updates.',
                  style: TextStyle(
                    fontSize: 13,
                    height: 1.45,
                    color: (inspection.aiSummary != null &&
                            inspection.aiSummary!.trim().isNotEmpty)
                        ? AppTheme.navy
                        : AppTheme.mutedSlate,
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 14),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Icon(
                      Icons.fact_check_outlined,
                      size: 18,
                      color: AppTheme.navy,
                    ),
                    const SizedBox(width: 8),
                    const Text(
                      'Human-in-the-Loop Review',
                      style: TextStyle(
                        fontSize: 14.5,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const Spacer(),
                    Text(
                      '$verifiedCount verified • $rejectedCount rejected',
                      style: const TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w600,
                        color: AppTheme.mutedSlate,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  (inspection.managerNotes != null &&
                          inspection.managerNotes!.trim().isNotEmpty)
                      ? inspection.managerNotes!
                      : 'No manager review notes added yet.',
                  style: TextStyle(
                    fontSize: 13,
                    color: (inspection.managerNotes != null &&
                            inspection.managerNotes!.trim().isNotEmpty)
                        ? AppTheme.navy
                        : AppTheme.mutedSlate,
                  ),
                ),
                if (reviewedText != null) ...[
                  const SizedBox(height: 6),
                  Text(
                    'Reviewed: $reviewedText',
                    style: const TextStyle(
                      fontSize: 11.5,
                      color: AppTheme.mutedSlate,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: 18),
        Text(
          'Inspection Photos (${inspection.photos.length})',
          style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 10),
        if (inspection.photos.isEmpty)
          const Card(
            child: Padding(
              padding: EdgeInsets.all(16),
              child: Text(
                'No photos attached to this inspection.',
                style: TextStyle(color: AppTheme.mutedSlate),
              ),
            ),
          )
        else
          ...inspection.photos.map(
            (photo) => Padding(
              padding: const EdgeInsets.only(bottom: 14),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 4,
                            ),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF1F5F9),
                              borderRadius: BorderRadius.circular(6),
                            ),
                            child: Text(
                              photo.angle.label.toUpperCase(),
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                          const Spacer(),
                          if (photo.modelVersion != null)
                            Text(
                              '${photo.modelVersion}${photo.inferenceLatencyMs != null ? ' • ${photo.inferenceLatencyMs} ms' : ''}',
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: AppTheme.mutedSlate,
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      if (photo.signedUrl != null)
                        DetectedPhotoPreview(
                          imageUrl: photo.signedUrl,
                          detections: photo.detections,
                        )
                      else
                        Container(
                          height: 160,
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            color: const Color(0xFFF1F5F9),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: const Text(
                            'Unable to generate signed image URL',
                            style: TextStyle(color: AppTheme.mutedSlate),
                          ),
                        ),
                      const SizedBox(height: 10),
                      if (photo.detections.isEmpty)
                        const Text(
                          'No damage detected on this angle.',
                          style: TextStyle(
                            fontSize: 12.5,
                            color: AppTheme.approvedFg,
                            fontWeight: FontWeight.w600,
                          ),
                        )
                      else
                        ...photo.detections.map(
                          (det) => Container(
                            margin: const EdgeInsets.only(top: 6),
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF8FAFC),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: AppTheme.border),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        '${det.displayClass} (${(det.confidence * 100).round()}%)',
                                        style: TextStyle(
                                          fontWeight: FontWeight.w700,
                                          fontSize: 13,
                                          decoration: det.humanRejected
                                              ? TextDecoration.lineThrough
                                              : null,
                                        ),
                                      ),
                                    ),
                                    SeverityChip(severity: det.severity),
                                    if (det.humanVerified) ...[
                                      const SizedBox(width: 6),
                                      const Icon(
                                        Icons.verified_rounded,
                                        size: 16,
                                        color: AppTheme.approvedFg,
                                      ),
                                    ] else if (det.humanRejected) ...[
                                      const SizedBox(width: 6),
                                      const Icon(
                                        Icons.cancel_rounded,
                                        size: 16,
                                        color: AppTheme.mutedSlate,
                                      ),
                                    ],
                                  ],
                                ),
                                if (det.overrideNotes != null &&
                                    det.overrideNotes!.isNotEmpty) ...[
                                  const SizedBox(height: 4),
                                  Text(
                                    'Override: ${det.overrideNotes}',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: AppTheme.mutedSlate,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}
