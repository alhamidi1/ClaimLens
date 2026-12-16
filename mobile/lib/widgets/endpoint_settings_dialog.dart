import 'package:flutter/material.dart';
import '../config/app_config.dart';
import '../theme/app_theme.dart';

class EndpointSettingsDialog extends StatefulWidget {
  const EndpointSettingsDialog({
    super.key,
    required this.endpointStore,
  });

  final EndpointStore endpointStore;

  static Future<void> show(BuildContext context, EndpointStore store) {
    return showDialog<void>(
      context: context,
      builder: (_) => EndpointSettingsDialog(endpointStore: store),
    );
  }

  @override
  State<EndpointSettingsDialog> createState() => _EndpointSettingsDialogState();
}

class _EndpointSettingsDialogState extends State<EndpointSettingsDialog> {
  late final TextEditingController _controller;
  String? _errorText;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.endpointStore.endpointUrl);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _applyPreset(String url) {
    setState(() {
      _controller.text = url;
      _errorText = null;
    });
  }

  Future<void> _save() async {
    final text = _controller.text.trim();
    final uri = Uri.tryParse(text);
    if (uri == null || !uri.hasScheme || !uri.hasAuthority) {
      setState(() {
        _errorText = 'Enter a valid http:// or https:// endpoint URL.';
      });
      return;
    }
    await widget.endpointStore.setEndpointUrl(text);
    if (!mounted) return;
    Navigator.of(context).pop();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('ML endpoint updated: $text'),
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Row(
        children: [
          Icon(Icons.tune_rounded, color: AppTheme.teal, size: 22),
          SizedBox(width: 8),
          Text('ML Inference Endpoint'),
        ],
      ),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Route mobile damage detection requests to the ClaimLens Vercel cloud gateway or a local FastAPI YOLOv8 server.',
              style: TextStyle(fontSize: 13, color: AppTheme.mutedSlate),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: _controller,
              keyboardType: TextInputType.url,
              decoration: InputDecoration(
                labelText: 'ML_SERVICE_URL',
                hintText: 'https://.../api/inspect',
                errorText: _errorText,
              ),
            ),
            const SizedBox(height: 14),
            const Text(
              'Quick Presets',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: AppTheme.slate,
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                ActionChip(
                  avatar: const Icon(Icons.cloud_outlined, size: 16),
                  label: const Text('Cloud (Vercel)'),
                  onPressed: () => _applyPreset(AppConfig.defaultCloudEndpoint),
                ),
                ActionChip(
                  avatar: const Icon(Icons.phone_android_rounded, size: 16),
                  label: const Text('Android Emulator'),
                  onPressed: () =>
                      _applyPreset(AppConfig.emulatorFastApiEndpoint),
                ),
                ActionChip(
                  avatar: const Icon(Icons.laptop_mac_rounded, size: 16),
                  label: const Text('Localhost FastAPI'),
                  onPressed: () =>
                      _applyPreset(AppConfig.localhostFastApiEndpoint),
                ),
              ],
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Cancel'),
        ),
        ElevatedButton(
          onPressed: _save,
          child: const Text('Save Endpoint'),
        ),
      ],
    );
  }
}
