import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/PageHeader";
import styles from "./index.module.less";
import { OffloadPolicyCard } from "./OffloadPolicyCard";

export default function OffloadPolicyPage() {
  const { t } = useTranslation();

  return (
    <div className={styles.page}>
      <PageHeader
        current={t("nav.offloadPolicy", "Tool Offload")}
        description={t("settingsCenter.descriptions.offloadPolicy")}
      />
      <OffloadPolicyCard />
    </div>
  );
}
