import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../models/claimlens_models.dart';

class AppTheme {
  AppTheme._();

  static const Color navy = Color(0xFF0F172A);
  static const Color slate = Color(0xFF334155);
  static const Color mutedSlate = Color(0xFF64748B);
  static const Color teal = Color(0xFF0D9488);
  static const Color sky = Color(0xFF0284C7);
  static const Color background = Color(0xFFF8FAFC);
  static const Color surface = Colors.white;
  static const Color border = Color(0xFFE2E8F0);

  static const Color pendingBg = Color(0xFFFEF3C7);
  static const Color pendingFg = Color(0xFFB45309);
  static const Color approvedBg = Color(0xFFD1FAE5);
  static const Color approvedFg = Color(0xFF047857);
  static const Color disputedBg = Color(0xFFFEE2E2);
  static const Color disputedFg = Color(0xFFB91C1C);

  static ThemeData light() {
    final colorScheme = ColorScheme.fromSeed(
      seedColor: teal,
      brightness: Brightness.light,
      primary: navy,
      secondary: teal,
      surface: surface,
    );

    final fontFamily = GoogleFonts.plusJakartaSans().fontFamily;
    final baseText = ThemeData.light().textTheme.apply(
          fontFamily: fontFamily,
          bodyColor: navy,
          displayColor: navy,
        );

    return ThemeData(
      useMaterial3: true,
      colorScheme: colorScheme,
      scaffoldBackgroundColor: background,
      fontFamily: fontFamily,
      textTheme: baseText,
      appBarTheme: AppBarTheme(
        backgroundColor: surface,
        foregroundColor: navy,
        elevation: 0,
        scrolledUnderElevation: 0.5,
        surfaceTintColor: Colors.transparent,
        titleTextStyle: baseText.titleMedium?.copyWith(
          fontWeight: FontWeight.w700,
          color: navy,
          fontSize: 18,
        ),
        shape: const Border(
          bottom: BorderSide(color: border, width: 1),
        ),
      ),
      cardTheme: CardThemeData(
        color: surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: border),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: surface,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 14,
          vertical: 14,
        ),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: teal, width: 1.6),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: navy,
          foregroundColor: Colors.white,
          elevation: 0,
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          textStyle: const TextStyle(
            fontWeight: FontWeight.w600,
            fontSize: 15,
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: navy,
          side: const BorderSide(color: border),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          textStyle: const TextStyle(
            fontWeight: FontWeight.w600,
            fontSize: 14,
          ),
        ),
      ),
    );
  }

  static Color severityColor(DamageSeverity severity) {
    switch (severity) {
      case DamageSeverity.minor:
        return const Color(0xFFF59E0B);
      case DamageSeverity.moderate:
        return const Color(0xFFF97316);
      case DamageSeverity.severe:
        return const Color(0xFFEF4444);
    }
  }
}

class StatusPill extends StatelessWidget {
  const StatusPill({super.key, required this.status});

  final InspectionStatus status;

  @override
  Widget build(BuildContext context) {
    late final Color bg;
    late final Color fg;
    late final IconData icon;

    switch (status) {
      case InspectionStatus.pendingReview:
        bg = AppTheme.pendingBg;
        fg = AppTheme.pendingFg;
        icon = Icons.schedule_rounded;
      case InspectionStatus.approved:
        bg = AppTheme.approvedBg;
        fg = AppTheme.approvedFg;
        icon = Icons.verified_rounded;
      case InspectionStatus.disputed:
        bg = AppTheme.disputedBg;
        fg = AppTheme.disputedFg;
        icon = Icons.warning_amber_rounded;
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13, color: fg),
          const SizedBox(width: 5),
          Text(
            status.label,
            style: TextStyle(
              color: fg,
              fontSize: 12,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}

class SeverityChip extends StatelessWidget {
  const SeverityChip({super.key, required this.severity});

  final DamageSeverity severity;

  @override
  Widget build(BuildContext context) {
    final color = AppTheme.severityColor(severity);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: color.withValues(alpha: 0.4)),
      ),
      child: Text(
        severity.label.toUpperCase(),
        style: TextStyle(
          color: color,
          fontSize: 10.5,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.4,
        ),
      ),
    );
  }
}
