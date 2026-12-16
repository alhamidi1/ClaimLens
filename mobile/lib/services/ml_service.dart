import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';
import '../models/claimlens_models.dart';

class MlServiceException implements Exception {
  MlServiceException(this.message, {this.statusCode});

  final String message;
  final int? statusCode;

  @override
  String toString() =>
      statusCode != null ? 'MlServiceException($statusCode): $message' : message;
}

class MlService {
  MlService({http.Client? httpClient}) : _client = httpClient ?? http.Client();

  final http.Client _client;

  Future<MlPredictResponse> predictDamage({
    required Uint8List imageBytes,
    required String filename,
    required String endpointUrl,
  }) async {
    final uri = Uri.tryParse(endpointUrl.trim());
    if (uri == null || !uri.hasScheme || !uri.hasAuthority) {
      throw MlServiceException('Invalid ML endpoint URL: $endpointUrl');
    }

    final lower = filename.toLowerCase();
    final mediaType = lower.endsWith('.png')
        ? MediaType('image', 'png')
        : lower.endsWith('.webp')
            ? MediaType('image', 'webp')
            : MediaType('image', 'jpeg');

    final request = http.MultipartRequest('POST', uri)
      ..files.add(
        http.MultipartFile.fromBytes(
          'file',
          imageBytes,
          filename: filename.isEmpty ? 'inspection.jpg' : filename,
          contentType: mediaType,
        ),
      );

    http.StreamedResponse streamed;
    try {
      streamed = await _client
          .send(request)
          .timeout(const Duration(seconds: 45));
    } on TimeoutException {
      throw MlServiceException(
        'Inference timed out after 45s. Check endpoint reachability.',
      );
    } catch (e) {
      throw MlServiceException('Failed to reach ML endpoint: $e');
    }

    final body = await streamed.stream.bytesToString();
    if (streamed.statusCode < 200 || streamed.statusCode >= 300) {
      String detail = body;
      try {
        final decoded = jsonDecode(body);
        if (decoded is Map && decoded['detail'] != null) {
          detail = decoded['detail'].toString();
        } else if (decoded is Map && decoded['error'] != null) {
          detail = decoded['error'].toString();
        }
      } catch (_) {}
      throw MlServiceException(
        detail.isEmpty ? 'Endpoint returned HTTP ${streamed.statusCode}' : detail,
        statusCode: streamed.statusCode,
      );
    }

    try {
      final decoded = jsonDecode(body);
      if (decoded is! Map<String, dynamic>) {
        throw MlServiceException('Unexpected JSON payload from ML endpoint.');
      }
      return MlPredictResponse.fromJson(decoded);
    } on FormatException catch (e) {
      throw MlServiceException('Invalid JSON from ML endpoint: ${e.message}');
    }
  }
}
