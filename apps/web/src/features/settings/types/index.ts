export type SettingsMap = Record<string, string>;

export interface SettingEntry {
    key: string;
    value: string;
}

export interface SettingsFilters {
    search?: string;
}
