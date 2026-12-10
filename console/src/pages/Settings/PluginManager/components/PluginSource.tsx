import { useTranslation } from "react-i18next";
import type { PluginInfo } from "@/api/modules/plugin";

export function PluginSource({ plugin }: { plugin: PluginInfo }) {
  const { t } = useTranslation();
  const current = plugin.installation_origin?.resource_id;
  const original = plugin.original_market_origin?.resource_id;
  if (
    !current &&
    !original &&
    (!plugin.market_source || plugin.market_source === "unknown")
  ) {
    return null;
  }

  return (
    <small>
      {t("pluginManager.currentSource")}{" "}
      {current ||
        t(
          plugin.market_source === "unverified"
            ? "pluginManager.unverifiedMarketSource"
            : "pluginManager.nonMarketSource",
        )}
      {original && original !== current && (
        <>
          {" "}
          · {t("pluginManager.originalMarketSource")} {original}
        </>
      )}
    </small>
  );
}
