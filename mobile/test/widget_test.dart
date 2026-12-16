import 'package:claimlens_mobile/config/app_config.dart';
import 'package:claimlens_mobile/screens/auth_screen.dart';
import 'package:claimlens_mobile/services/supabase_service.dart';
import 'package:claimlens_mobile/theme/app_theme.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('AuthScreen renders Google and Email Sign-In controls cleanly',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final endpointStore = EndpointStore();
    final supabaseService = SupabaseService();

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: AuthScreen(
          supabaseService: supabaseService,
          endpointStore: endpointStore,
        ),
      ),
    );

    expect(find.text('ClaimLens'), findsOneWidget);
    expect(find.text('Sign In with Email'), findsOneWidget);
    expect(find.text('Continue with Google'), findsOneWidget);

    await tester.tap(find.text('Sign Up'));
    await tester.pumpAndSettle();

    expect(find.text('Create Field Agent Account'), findsOneWidget);
    expect(find.text('Full Name'), findsOneWidget);
  });
}
