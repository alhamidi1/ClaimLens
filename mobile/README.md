# ClaimLens Mobile App (Flutter + Supabase)

Android & Web field-agent inspection app for **ClaimLens** — zero-hardware vehicle check-in/check-out AI damage inspection synced with Supabase and the ClaimLens Web Dashboard.

## Architecture (`lib/`)

- `config/app_config.dart`: Supabase project config, OAuth callback scheme (`id.ac.uii.claimlens://login-callback`), and persistent `EndpointStore` (`ML_SERVICE_URL`).
- `models/claimlens_models.dart`: Typed models & JSON parsers (`Vehicle`, `Inspection`, `InspectionPhoto`, `DamageDetection`, `DamageBbox`, `MlPredictResponse`).
- `services/ml_service.dart`: Multipart image inference client targeting either the Vercel gateway (`/api/inspect`) or local FastAPI (`/predict`).
- `services/supabase_service.dart`: Supabase Auth (Google OAuth + Email/Password), `vehicles` / `inspections` queries, signed Storage URLs (`inspection-photos`), and inspection upload pipeline.
- `widgets/bbox_overlay.dart`: `BboxOverlay` + `BboxPainter` (`CustomPainter`) supporting normalized `[0, 1]` and pixel bounding boxes with severity & human verification status badges.
- `widgets/endpoint_settings_dialog.dart`: Runtime Endpoint Settings dialog to toggle between Cloud (`/api/inspect`), Android Emulator (`http://10.0.2.2:8000/predict`), and Localhost FastAPI (`http://127.0.0.1:8000/predict`).
- `screens/auth_screen.dart`: Google Sign-In (`id.ac.uii.claimlens://login-callback`) + Email/Password Sign-In & Sign-Up.
- `screens/home_screen.dart`: Live fleet vehicles, agent inspection history with status pills (`pending_review`, `approved`, `disputed`), pull-to-refresh, and Endpoint Settings.
- `screens/guided_inspection_screen.dart`: Vehicle selector, Check-In vs Check-Out toggle, odometer input, 5 guided photo slots (`front`, `rear`, `left`, `right`, `closeup`), instant AI bounding-box preview, and Supabase Storage + DB sync.
- `screens/inspection_detail_screen.dart`: Detailed view showing uploaded photos with `BboxOverlay`, human-in-the-loop verification status, manager notes, and Gemini AI summary synced from the Web Dashboard.

## Verification Commands

```bash
flutter analyze
flutter test
flutter build apk --release
flutter build web
```
