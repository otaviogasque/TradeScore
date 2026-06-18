export class SettingsMapper {
  static toMap(settings: { key: string; value: string }[]): Record<string, string> {
    return settings.reduce((acc, s) => ({ ...acc, [s.key]: s.value }), {} as Record<string, string>);
  }

  static toList(settingsMap: Record<string, string>): { key: string; value: string }[] {
    return Object.entries(settingsMap).map(([key, value]) => ({ key, value }));
  }
}
