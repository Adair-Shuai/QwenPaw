// The embedded startup window also reads this API before any workspace exists.
import { httpRequest } from "../httpRequest";

export interface ThemeDarkConfig {
  accent?: string;
  accent_bg?: string;
  surface?: string;
}

export interface ThemeConfig {
  accent?: string;
  accent_hover?: string;
  accent_bg?: string;
  radius?: string;
  dark?: ThemeDarkConfig;
}

export const themeApi = {
  get: () => httpRequest<ThemeConfig>("/config/theme"),

  update: (theme: ThemeConfig) =>
    httpRequest<ThemeConfig>("/config/theme", {
      method: "PUT",
      body: JSON.stringify(theme),
    }),

  reset: () => httpRequest<void>("/config/theme", { method: "DELETE" }),
};
