import { createContext, type ReactNode } from "react";

/** Workspace actions mounted beside the settings breadcrumb in dual-sidebar mode. */
export const SettingsToolbarContext = createContext<ReactNode>(null);
