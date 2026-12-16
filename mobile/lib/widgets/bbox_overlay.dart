import 'dart:async';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import '../models/claimlens_models.dart';
import '../theme/app_theme.dart';

/// Draws YOLOv8 / Gemini Vision damage bounding boxes over an image.
/// Supports both normalized [0, 1] coordinates and pixel coordinates
/// (mapped against [imageSize]).
class BboxOverlay extends StatelessWidget {
  const BboxOverlay({
    super.key,
    required this.detections,
    this.imageSize,
    this.bboxSpaceSize,
    this.fit = BoxFit.contain,
    this.showRejected = true,
  });

  final List<DamageDetection> detections;
  final Size? imageSize;
  final Size? bboxSpaceSize;
  final BoxFit fit;
  final bool showRejected;

  @override
  Widget build(BuildContext context) {
    final visible = showRejected
        ? detections
        : detections.where((d) => !d.humanRejected).toList(growable: false);

    return CustomPaint(
      painter: BboxPainter(
        detections: visible,
        imageSize: imageSize,
        bboxSpaceSize: bboxSpaceSize,
        fit: fit,
      ),
      child: const SizedBox.expand(),
    );
  }
}

class BboxPainter extends CustomPainter {
  BboxPainter({
    required this.detections,
    this.imageSize,
    this.bboxSpaceSize,
    this.fit = BoxFit.contain,
  });

  final List<DamageDetection> detections;
  final Size? imageSize;
  final Size? bboxSpaceSize;
  final BoxFit fit;

  Rect _computeImageRect(Size canvasSize) {
    if (imageSize == null ||
        imageSize!.width <= 0 ||
        imageSize!.height <= 0) {
      return Offset.zero & canvasSize;
    }
    final fitted = applyBoxFit(fit, imageSize!, canvasSize);
    final dst = fitted.destination;
    final dx = (canvasSize.width - dst.width) / 2.0;
    final dy = (canvasSize.height - dst.height) / 2.0;
    return Rect.fromLTWH(dx, dy, dst.width, dst.height);
  }

  Rect _resolveBoxRect(DamageBbox bbox, Rect imageRect) {
    if (bbox.isNormalized) {
      return Rect.fromLTRB(
        imageRect.left + bbox.x1 * imageRect.width,
        imageRect.top + bbox.y1 * imageRect.height,
        imageRect.left + bbox.x2 * imageRect.width,
        imageRect.top + bbox.y2 * imageRect.height,
      );
    }

    final refSize = bboxSpaceSize ?? imageSize;
    final srcW = (refSize != null && refSize.width > 0)
        ? refSize.width
        : math.max(bbox.x2, 1.0);
    final srcH = (refSize != null && refSize.height > 0)
        ? refSize.height
        : math.max(bbox.y2, 1.0);

    final scaleX = imageRect.width / srcW;
    final scaleY = imageRect.height / srcH;
    return Rect.fromLTRB(
      imageRect.left + bbox.x1 * scaleX,
      imageRect.top + bbox.y1 * scaleY,
      imageRect.left + bbox.x2 * scaleX,
      imageRect.top + bbox.y2 * scaleY,
    );
  }

  Color _colorForDetection(DamageDetection detection) {
    if (detection.humanRejected) return const Color(0xFF94A3B8);
    if (detection.humanVerified) return const Color(0xFF10B981);
    return AppTheme.severityColor(detection.severity);
  }

  @override
  void paint(Canvas canvas, Size size) {
    if (detections.isEmpty || size.isEmpty) return;
    final imageRect = _computeImageRect(size);

    for (final detection in detections) {
      final rawRect = _resolveBoxRect(detection.bbox, imageRect);
      final clamped = Rect.fromLTRB(
        rawRect.left.clamp(0.0, size.width),
        rawRect.top.clamp(0.0, size.height),
        rawRect.right.clamp(0.0, size.width),
        rawRect.bottom.clamp(0.0, size.height),
      );
      if (clamped.width < 2 || clamped.height < 2) continue;

      final color = _colorForDetection(detection);
      final fillPaint = Paint()
        ..color = color.withValues(alpha: detection.humanRejected ? 0.06 : 0.14)
        ..style = PaintingStyle.fill;
      final strokePaint = Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = detection.humanRejected ? 1.5 : 2.4;

      final rrect = RRect.fromRectAndRadius(clamped, const Radius.circular(6));
      canvas.drawRRect(rrect, fillPaint);
      canvas.drawRRect(rrect, strokePaint);

      final pct = (detection.confidence * 100).round();
      final statusSuffix = detection.humanVerified
          ? ' ✓'
          : detection.humanRejected
              ? ' ✕'
              : '';
      final labelText =
          '${detection.displayClass} $pct% • ${detection.severity.label}$statusSuffix';

      final textPainter = TextPainter(
        text: TextSpan(
          text: labelText,
          style: TextStyle(
            color: Colors.white,
            fontSize: 10.5,
            fontWeight: FontWeight.w700,
            decoration: detection.humanRejected
                ? TextDecoration.lineThrough
                : TextDecoration.none,
          ),
        ),
        textDirection: TextDirection.ltr,
        maxLines: 1,
      )..layout();

      final pillWidth = textPainter.width + 10;
      final pillHeight = textPainter.height + 5;
      final pillTop = clamped.top - pillHeight - 2 >= 0
          ? clamped.top - pillHeight - 2
          : clamped.top + 2;
      final pillLeft = clamped.left
          .clamp(0.0, math.max(0.0, size.width - pillWidth))
          .toDouble();

      final pillRect = RRect.fromRectAndRadius(
        Rect.fromLTWH(pillLeft, pillTop, pillWidth, pillHeight),
        const Radius.circular(5),
      );
      canvas.drawRRect(pillRect, Paint()..color = color);
      textPainter.paint(canvas, Offset(pillLeft + 5, pillTop + 2.5));
    }
  }

  @override
  bool shouldRepaint(covariant BboxPainter oldDelegate) {
    return oldDelegate.detections != detections ||
        oldDelegate.imageSize != imageSize ||
        oldDelegate.bboxSpaceSize != bboxSpaceSize ||
        oldDelegate.fit != fit;
  }
}

/// Renders an image (from in-memory bytes or network URL) along with an
/// accurately aligned [BboxOverlay].
class DetectedPhotoPreview extends StatefulWidget {
  const DetectedPhotoPreview({
    super.key,
    this.imageBytes,
    this.imageUrl,
    required this.detections,
    this.bboxSpaceSize,
    this.aspectRatio = 4 / 3,
    this.borderRadius = 12,
  }) : assert(imageBytes != null || imageUrl != null);

  final Uint8List? imageBytes;
  final String? imageUrl;
  final List<DamageDetection> detections;
  final Size? bboxSpaceSize;
  final double aspectRatio;
  final double borderRadius;

  @override
  State<DetectedPhotoPreview> createState() => _DetectedPhotoPreviewState();
}

class _DetectedPhotoPreviewState extends State<DetectedPhotoPreview> {
  Size? _naturalSize;
  ImageStream? _imageStream;
  ImageStreamListener? _listener;

  @override
  void initState() {
    super.initState();
    _resolveImageSize();
  }

  @override
  void didUpdateWidget(covariant DetectedPhotoPreview oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.imageBytes != widget.imageBytes ||
        oldWidget.imageUrl != widget.imageUrl) {
      _detachListener();
      _naturalSize = null;
      _resolveImageSize();
    }
  }

  @override
  void dispose() {
    _detachListener();
    super.dispose();
  }

  void _detachListener() {
    if (_imageStream != null && _listener != null) {
      _imageStream!.removeListener(_listener!);
    }
    _imageStream = null;
    _listener = null;
  }

  Future<void> _resolveImageSize() async {
    if (widget.imageBytes != null) {
      try {
        final codec = await ui.instantiateImageCodec(widget.imageBytes!);
        final frame = await codec.getNextFrame();
        if (!mounted) return;
        setState(() {
          _naturalSize = Size(
            frame.image.width.toDouble(),
            frame.image.height.toDouble(),
          );
        });
        frame.image.dispose();
      } catch (_) {
        // Ignore decode failures; BboxOverlay falls back gracefully.
      }
      return;
    }

    if (widget.imageUrl != null && widget.imageUrl!.isNotEmpty) {
      final provider = NetworkImage(widget.imageUrl!);
      final stream = provider.resolve(const ImageConfiguration());
      _imageStream = stream;
      _listener = ImageStreamListener((ImageInfo info, bool _) {
        if (!mounted) return;
        setState(() {
          _naturalSize = Size(
            info.image.width.toDouble(),
            info.image.height.toDouble(),
          );
        });
      }, onError: (_, _) {});
      stream.addListener(_listener!);
    }
  }

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(widget.borderRadius),
      child: AspectRatio(
        aspectRatio: widget.aspectRatio,
        child: Container(
          color: const Color(0xFF0F172A),
          child: Stack(
            fit: StackFit.expand,
            children: [
              if (widget.imageBytes != null)
                Image.memory(
                  widget.imageBytes!,
                  fit: BoxFit.contain,
                  gaplessPlayback: true,
                )
              else
                Image.network(
                  widget.imageUrl!,
                  fit: BoxFit.contain,
                  loadingBuilder: (context, child, progress) {
                    if (progress == null) return child;
                    return const Center(
                      child: CircularProgressIndicator(
                        color: Colors.white70,
                        strokeWidth: 2,
                      ),
                    );
                  },
                  errorBuilder: (_, _, _) => const Center(
                    child: Icon(
                      Icons.broken_image_outlined,
                      color: Colors.white54,
                      size: 36,
                    ),
                  ),
                ),
              Positioned.fill(
                child: BboxOverlay(
                  detections: widget.detections,
                  imageSize: _naturalSize,
                  bboxSpaceSize: widget.bboxSpaceSize,
                  fit: BoxFit.contain,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
