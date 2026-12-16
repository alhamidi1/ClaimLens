import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'config/app_config.dart';
import 'screens/auth_screen.dart';
import 'screens/home_screen.dart';
import 'services/ml_service.dart';
import 'services/supabase_service.dart';
import 'theme/app_theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  await Supabase.initialize(
    url: AppConfig.supabaseUrl,
    publishableKey: AppConfig.supabaseAnonKey,
  );

  final endpointStore = EndpointStore();
  await endpointStore.load();

  runApp(ClaimLensApp(endpointStore: endpointStore));
}

class ClaimLensApp extends StatefulWidget {
  const ClaimLensApp({
    super.key,
    required this.endpointStore,
    this.supabaseService,
    this.mlService,
  });

  final EndpointStore endpointStore;
  final SupabaseService? supabaseService;
  final MlService? mlService;

  @override
  State<ClaimLensApp> createState() => _ClaimLensAppState();
}

class _ClaimLensAppState extends State<ClaimLensApp> {
  late final SupabaseService _supabaseService;
  late final MlService _mlService;

  @override
  void initState() {
    super.initState();
    _supabaseService = widget.supabaseService ?? SupabaseService();
    _mlService = widget.mlService ?? MlService();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'ClaimLens Mobile',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      home: StreamBuilder<AuthState>(
        stream: _supabaseService.authStateChanges,
        builder: (context, snapshot) {
          final session =
              snapshot.data?.session ?? Supabase.instance.client.auth.currentSession;
          if (session != null) {
            return HomeScreen(
              supabaseService: _supabaseService,
              mlService: _mlService,
              endpointStore: widget.endpointStore,
            );
          }
          return AuthScreen(
            supabaseService: _supabaseService,
            endpointStore: widget.endpointStore,
          );
        },
      ),
    );
  }
}
