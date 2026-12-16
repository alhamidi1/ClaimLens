import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../config/app_config.dart';
import '../models/claimlens_models.dart';
import '../services/ml_service.dart';
import '../services/supabase_service.dart';
import '../theme/app_theme.dart';
import '../widgets/endpoint_settings_dialog.dart';
import 'guided_inspection_screen.dart';
import 'inspection_detail_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({
    super.key,
    required this.supabaseService,
    required this.mlService,
    required this.endpointStore,
  });

  final SupabaseService supabaseService;
  final MlService mlService;
  final EndpointStore endpointStore;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  bool _loading = true;
  String? _error;
  List<Vehicle> _vehicles = const [];
  List<Inspection> _inspections = const [];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final results = await Future.wait([
        widget.supabaseService.fetchVehicles(),
        widget.supabaseService.fetchMyInspections(),
      ]);
      if (!mounted) return;
      setState(() {
        _vehicles = results[0] as List<Vehicle>;
        _inspections = results[1] as List<Inspection>;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = 'Failed to sync Supabase data: $e';
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _openGuidedInspection({Vehicle? preselected}) async {
    if (_vehicles.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('No active vehicles loaded yet. Pull down to refresh.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
      return;
    }

    final createdId = await Navigator.of(context).push<String>(
      MaterialPageRoute(
        builder: (_) => GuidedInspectionScreen(
          vehicles: _vehicles,
          initialVehicle: preselected,
          supabaseService: widget.supabaseService,
          mlService: widget.mlService,
          endpointStore: widget.endpointStore,
        ),
      ),
    );
    await _loadData();
    if (createdId != null && mounted) {
      await Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => InspectionDetailScreen(
            inspectionId: createdId,
            supabaseService: widget.supabaseService,
          ),
        ),
      );
      await _loadData();
    }
  }

  @override
  Widget build(BuildContext context) {
    final userEmail = widget.supabaseService.currentUser?.email ?? 'Field Agent';
    final pendingCount = _inspections
        .where((i) => i.status == InspectionStatus.pendingReview)
        .length;
    final approvedCount = _inspections
        .where((i) => i.status == InspectionStatus.approved)
        .length;
    final disputedCount = _inspections
        .where((i) => i.status == InspectionStatus.disputed)
        .length;

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('ClaimLens'),
            Text(
              userEmail,
              style: const TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w500,
                color: AppTheme.mutedSlate,
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'ML Endpoint Settings',
            icon: const Icon(Icons.tune_rounded),
            onPressed: () =>
                EndpointSettingsDialog.show(context, widget.endpointStore),
          ),
          IconButton(
            tooltip: 'Sign Out',
            icon: const Icon(Icons.logout_rounded),
            onPressed: () => widget.supabaseService.signOut(),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _loadData,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            _HeroStartCard(
              endpointStore: widget.endpointStore,
              onStart: () => _openGuidedInspection(),
              onOpenSettings: () =>
                  EndpointSettingsDialog.show(context, widget.endpointStore),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: _StatTile(
                    label: 'Pending',
                    value: '$pendingCount',
                    color: AppTheme.pendingFg,
                    bgColor: AppTheme.pendingBg,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _StatTile(
                    label: 'Approved',
                    value: '$approvedCount',
                    color: AppTheme.approvedFg,
                    bgColor: AppTheme.approvedBg,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _StatTile(
                    label: 'Disputed',
                    value: '$disputedCount',
                    color: AppTheme.disputedFg,
                    bgColor: AppTheme.disputedBg,
                  ),
                ),
              ],
            ),
            if (_error != null) ...[
              const SizedBox(height: 16),
              Card(
                color: AppTheme.disputedBg,
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.error_outline_rounded,
                        color: AppTheme.disputedFg,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          _error!,
                          style: const TextStyle(
                            color: AppTheme.disputedFg,
                            fontSize: 13,
                          ),
                        ),
                      ),
                      TextButton(
                        onPressed: _loadData,
                        child: const Text('Retry'),
                      ),
                    ],
                  ),
                ),
              ),
            ],
            const SizedBox(height: 20),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Active Fleet Vehicles',
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                ),
                Text(
                  '${_vehicles.length} units',
                  style: const TextStyle(
                    fontSize: 12.5,
                    color: AppTheme.mutedSlate,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            if (_loading && _vehicles.isEmpty)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 20),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_vehicles.isEmpty)
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(16),
                  child: Text(
                    'No active fleet vehicles found in Supabase.',
                    style: TextStyle(color: AppTheme.mutedSlate),
                  ),
                ),
              )
            else
              SizedBox(
                height: 122,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: _vehicles.length,
                  separatorBuilder: (_, _) => const SizedBox(width: 10),
                  itemBuilder: (context, index) {
                    final v = _vehicles[index];
                    return SizedBox(
                      width: 215,
                      child: InkWell(
                        borderRadius: BorderRadius.circular(14),
                        onTap: () => _openGuidedInspection(preselected: v),
                        child: Card(
                          child: Padding(
                            padding: const EdgeInsets.all(12),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Row(
                                  mainAxisAlignment:
                                      MainAxisAlignment.spaceBetween,
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 8,
                                        vertical: 4,
                                      ),
                                      decoration: BoxDecoration(
                                        color: AppTheme.navy,
                                        borderRadius: BorderRadius.circular(6),
                                      ),
                                      child: Text(
                                        v.plateNumber,
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontSize: 11.5,
                                          fontWeight: FontWeight.w700,
                                          letterSpacing: 0.4,
                                        ),
                                      ),
                                    ),
                                    const Icon(
                                      Icons.arrow_forward_ios_rounded,
                                      size: 13,
                                      color: AppTheme.mutedSlate,
                                    ),
                                  ],
                                ),
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      '${v.brand} ${v.model}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w700,
                                        fontSize: 14,
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      [
                                        if (v.year != null) '${v.year}',
                                        if (v.color != null) v.color!,
                                      ].join(' • '),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 12,
                                        color: AppTheme.mutedSlate,
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    );
                  },
                ),
              ),
            const SizedBox(height: 22),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'My Inspections',
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                ),
                Text(
                  '${_inspections.length} total',
                  style: const TextStyle(
                    fontSize: 12.5,
                    color: AppTheme.mutedSlate,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            if (!_loading && _inspections.isEmpty)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    children: [
                      const Icon(
                        Icons.assignment_outlined,
                        size: 36,
                        color: AppTheme.mutedSlate,
                      ),
                      const SizedBox(height: 8),
                      const Text(
                        'No inspections submitted yet',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                      const SizedBox(height: 4),
                      const Text(
                        'Tap a vehicle above or "Start Guided Inspection" to run your first AI walkaround.',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 12.5,
                          color: AppTheme.mutedSlate,
                        ),
                      ),
                    ],
                  ),
                ),
              )
            else
              ..._inspections.map(
                (inspection) => Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: _InspectionListCard(
                    inspection: inspection,
                    onTap: () async {
                      await Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => InspectionDetailScreen(
                            inspectionId: inspection.id,
                            supabaseService: widget.supabaseService,
                          ),
                        ),
                      );
                      await _loadData();
                    },
                  ),
                ),
              ),
            const SizedBox(height: 24),
          ],
        ),
      ),
    );
  }
}

class _HeroStartCard extends StatelessWidget {
  const _HeroStartCard({
    required this.endpointStore,
    required this.onStart,
    required this.onOpenSettings,
  });

  final EndpointStore endpointStore;
  final VoidCallback onStart;
  final VoidCallback onOpenSettings;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [AppTheme.navy, Color(0xFF0F766E)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(18),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.16),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: const Text(
                  '5-ANGLE AI WALKAROUND',
                  style: TextStyle(
                    color: Colors.white,
                    fontSize: 10.5,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.5,
                  ),
                ),
              ),
              const Spacer(),
              InkWell(
                onTap: onOpenSettings,
                borderRadius: BorderRadius.circular(999),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  child: Row(
                    children: [
                      const Icon(Icons.dns_outlined, color: Colors.white70, size: 14),
                      const SizedBox(width: 4),
                      AnimatedBuilder(
                        animation: endpointStore,
                        builder: (_, _) {
                          final isLocal =
                              endpointStore.endpointUrl.startsWith('http://');
                          return Text(
                            isLocal ? 'Local FastAPI' : 'Cloud API',
                            style: const TextStyle(
                              color: Colors.white70,
                              fontSize: 11.5,
                              fontWeight: FontWeight.w600,
                            ),
                          );
                        },
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          const Text(
            'Inspect Rental Vehicle',
            style: TextStyle(
              color: Colors.white,
              fontSize: 20,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'Log Check-In or Check-Out condition with live damage bounding boxes and manager review sync.',
            style: TextStyle(
              color: Colors.white.withValues(alpha: 0.85),
              fontSize: 13,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 16),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton.icon(
              onPressed: onStart,
              style: ElevatedButton.styleFrom(
                backgroundColor: Colors.white,
                foregroundColor: AppTheme.navy,
              ),
              icon: const Icon(Icons.camera_alt_rounded),
              label: const Text('Start Guided Inspection'),
            ),
          ),
        ],
      ),
    );
  }
}

class _StatTile extends StatelessWidget {
  const _StatTile({
    required this.label,
    required this.value,
    required this.color,
    required this.bgColor,
  });

  final String label;
  final String value;
  final Color color;
  final Color bgColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppTheme.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
            decoration: BoxDecoration(
              color: bgColor,
              borderRadius: BorderRadius.circular(999),
            ),
            child: Text(
              label,
              style: TextStyle(
                color: color,
                fontSize: 11,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          const SizedBox(height: 8),
          Text(
            value,
            style: const TextStyle(
              fontSize: 22,
              fontWeight: FontWeight.w800,
              color: AppTheme.navy,
            ),
          ),
        ],
      ),
    );
  }
}

class _InspectionListCard extends StatelessWidget {
  const _InspectionListCard({
    required this.inspection,
    required this.onTap,
  });

  final Inspection inspection;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final dateText = inspection.createdAt != null
        ? DateFormat('dd MMM yyyy, HH:mm').format(inspection.createdAt!.toLocal())
        : 'Just now';
    final plate = inspection.vehicle?.plateNumber ?? 'Unknown Plate';
    final model = inspection.vehicle?.displayName ?? 'Fleet Vehicle';

    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: onTap,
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
                      plate,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 12,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 4,
                    ),
                    decoration: BoxDecoration(
                      color: inspection.inspectionType == InspectionType.checkIn
                          ? const Color(0xFFE0F2FE)
                          : const Color(0xFFF3E8FF),
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Text(
                      inspection.inspectionType.label,
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: inspection.inspectionType ==
                                InspectionType.checkIn
                            ? const Color(0xFF0369A1)
                            : const Color(0xFF7E22CE),
                      ),
                    ),
                  ),
                  const Spacer(),
                  StatusPill(status: inspection.status),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                model,
                style: const TextStyle(
                  fontWeight: FontWeight.w700,
                  fontSize: 15,
                ),
              ),
              const SizedBox(height: 6),
              Row(
                children: [
                  const Icon(
                    Icons.photo_library_outlined,
                    size: 14,
                    color: AppTheme.mutedSlate,
                  ),
                  const SizedBox(width: 4),
                  Text(
                    '${inspection.photos.length} photos',
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppTheme.mutedSlate,
                    ),
                  ),
                  const SizedBox(width: 12),
                  const Icon(
                    Icons.center_focus_weak_rounded,
                    size: 14,
                    color: AppTheme.mutedSlate,
                  ),
                  const SizedBox(width: 4),
                  Text(
                    '${inspection.detections.length} detections',
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppTheme.mutedSlate,
                    ),
                  ),
                  const Spacer(),
                  Text(
                    dateText,
                    style: const TextStyle(
                      fontSize: 11.5,
                      color: AppTheme.mutedSlate,
                    ),
                  ),
                ],
              ),
              if (inspection.aiSummary != null &&
                  inspection.aiSummary!.isNotEmpty) ...[
                const SizedBox(height: 8),
                Row(
                  children: [
                    const Icon(
                      Icons.auto_awesome_rounded,
                      size: 14,
                      color: AppTheme.teal,
                    ),
                    const SizedBox(width: 5),
                    Expanded(
                      child: Text(
                        inspection.aiSummary!,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppTheme.teal,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
