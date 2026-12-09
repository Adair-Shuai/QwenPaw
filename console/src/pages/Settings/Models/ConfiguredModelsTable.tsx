import { useMemo } from "react";
import { Table } from "antd";
import { useTranslation } from "react-i18next";
import type { ActiveModelsInfo, ProviderInfo } from "@/api/types";
import { buildEligibleProviders } from "../../Chat/ModelSelector/modelSelectorModels";
import styles from "./index.module.less";

export function ConfiguredModelsTable({
  providers,
  activeModels,
  onManage,
}: {
  providers: ProviderInfo[];
  activeModels: ActiveModelsInfo | null;
  onManage: (provider: ProviderInfo) => void;
}) {
  const { t } = useTranslation();
  const rows = useMemo(() => {
    const byId = new Map(providers.map((provider) => [provider.id, provider]));
    return (["chat", "decision"] as const).flatMap((type) =>
      buildEligibleProviders(providers, type).flatMap((eligible) => {
        const provider = byId.get(eligible.id)!;
        const slot = activeModels?.default_models?.[type];
        return eligible.models.map((model) => ({
          key: JSON.stringify([provider.id, type, model.id]),
          model: model.id,
          provider,
          type,
          isDefault:
            slot?.provider_id === provider.id && slot.model === model.id,
        }));
      }),
    );
  }, [providers, activeModels]);
  if (!rows.length) return null;
  return (
    <section
      className={styles.modelCatalog}
      aria-label={t("modelSelector.configuredModels")}
    >
      <h2>{t("modelSelector.configuredModels")}</h2>
      <Table
        size="small"
        dataSource={rows}
        scroll={{ x: 520 }}
        pagination={{
          pageSize: 10,
          showSizeChanger: false,
          hideOnSinglePage: true,
        }}
        columns={[
          {
            title: t("models.modelIdLabel"),
            render: (_, row) => (
              <button
                type="button"
                className={styles.modelLink}
                onClick={() => onManage(row.provider)}
              >
                {row.model}
              </button>
            ),
          },
          {
            title: t("models.providersTitle"),
            render: (_, row) => row.provider.name,
          },
          {
            title: t("models.modelType"),
            render: (_, row) =>
              t(
                row.type === "decision"
                  ? "models.modelTypeDecision"
                  : "models.modelTypeChat",
              ),
          },
          {
            title: t("models.defaultModels"),
            render: (_, row) =>
              row.isDefault
                ? t(
                    row.type === "decision"
                      ? "models.defaultDecisionModel"
                      : "models.defaultChatModel",
                  )
                : "—",
          },
        ]}
      />
    </section>
  );
}
