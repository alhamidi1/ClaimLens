import 'package:claimlens_mobile/models/claimlens_models.dart';
import 'package:claimlens_mobile/widgets/bbox_overlay.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('BboxOverlay Widget & Painter', () {
    testWidgets('renders CustomPaint overlay for normalized & pixel detections',
        (tester) async {
      final detections = [
        const DamageDetection(
          damageClass: 'dent',
          confidence: 0.92,
          bbox: DamageBbox(x1: 0.1, y1: 0.2, x2: 0.5, y2: 0.6),
          severity: DamageSeverity.moderate,
        ),
        const DamageDetection(
          damageClass: 'lamp_broken',
          confidence: 0.79,
          bbox: DamageBbox(x1: 400, y1: 200, x2: 600, y2: 360),
          severity: DamageSeverity.severe,
          humanVerified: true,
        ),
      ];

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Center(
              child: SizedBox(
                width: 320,
                height: 240,
                child: BboxOverlay(
                  detections: detections,
                  imageSize: const Size(800, 600),
                ),
              ),
            ),
          ),
        ),
      );

      final customPaintFinder = find.descendant(
        of: find.byType(BboxOverlay),
        matching: find.byType(CustomPaint),
      );
      expect(customPaintFinder, findsOneWidget);

      final customPaint = tester.widget<CustomPaint>(customPaintFinder);
      expect(customPaint.painter, isA<BboxPainter>());
      final painter = customPaint.painter! as BboxPainter;
      expect(painter.detections, hasLength(2));
      expect(painter.imageSize, const Size(800, 600));
    });

    testWidgets('filters rejected detections when showRejected is false',
        (tester) async {
      final detections = [
        const DamageDetection(
          damageClass: 'scratch',
          confidence: 0.65,
          bbox: DamageBbox(x1: 0.2, y1: 0.2, x2: 0.4, y2: 0.4),
          severity: DamageSeverity.minor,
          humanRejected: true,
        ),
        const DamageDetection(
          damageClass: 'crack',
          confidence: 0.88,
          bbox: DamageBbox(x1: 0.5, y1: 0.5, x2: 0.8, y2: 0.8),
          severity: DamageSeverity.severe,
        ),
      ];

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SizedBox(
              width: 300,
              height: 200,
              child: BboxOverlay(
                detections: detections,
                showRejected: false,
              ),
            ),
          ),
        ),
      );

      final customPaint = tester.widget<CustomPaint>(
        find.descendant(
          of: find.byType(BboxOverlay),
          matching: find.byType(CustomPaint),
        ),
      );
      final painter = customPaint.painter! as BboxPainter;
      expect(painter.detections, hasLength(1));
      expect(painter.detections.first.damageClass, 'crack');
    });
  });
}
