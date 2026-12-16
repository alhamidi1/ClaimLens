import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

class AppConfig {
  AppConfig._();

  static const String supabaseUrl = 'https://cuwdrptoehiygmxrtawn.supabase.co';
  static const String supabaseAnonKey =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.'
      'eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN1d2RycHRvZWhpeWdteHJ0YXduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNTc5MzksImV4cCI6MjExMjkzMzkzOX0.'
      'O_rzSx5RBuyFvmZ2H9iO-4L_RbPa8qUkHnrb6i2CZhQ';

  static const String oauthCallbackUrl = 'id.ac.uii.claimlens://login-callback';
  static const String storageBucket = 'inspection-photos';

  /// Default cloud endpoint (updated once Vercel web deployment is live).
  /// Override at build time with `--dart-define=ML_SERVICE_URL=...` or via
  /// the in-app Endpoint Settings dialog.
  static const String defaultCloudEndpoint = String.fromEnvironment(
    'ML_SERVICE_URL',
    defaultValue: 'https://claimlens-web-kappa.vercel.app/api/inspect',
  );

  static const String emulatorFastApiEndpoint = 'http://10.0.2.2:8000/predict';
  static const String localhostFastApiEndpoint = 'http://127.0.0.1:8000/predict';
}

class EndpointStore extends ChangeNotifier {
  static const String _prefsKey = 'claimlens_ml_endpoint_url';

  String _endpointUrl = AppConfig.defaultCloudEndpoint;

  String get endpointUrl => _endpointUrl;

  Future<void> load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getString(_prefsKey);
      if (saved != null && saved.trim().isNotEmpty) {
        _endpointUrl = saved.trim();
        notifyListeners();
      }
    } catch (_) {
      // Fall back to defaultCloudEndpoint if prefs unavailable (e.g. unit tests).
    }
  }

  Future<void> setEndpointUrl(String url) async {
    final trimmed = url.trim();
    if (trimmed.isEmpty) return;
    _endpointUrl = trimmed;
    notifyListeners();
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_prefsKey, trimmed);
    } catch (_) {
      // Ignore storage failures in ephemeral test contexts.
    }
  }
}
