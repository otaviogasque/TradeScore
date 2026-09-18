export function toSettingsMap(settings: { key: string; value: string }[]) {
  return settings.reduce((acc, s) => ({ ...acc, [s.key]: s.value }), {} as Record<string, string>);
}
// socorro