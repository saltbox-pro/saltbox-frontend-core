import { ReloadOutlined } from "@ant-design/icons";
import { Button, Modal } from "antd";
import { useTranslation } from "react-i18next";

import { dashboardStore } from "../../model/dashboard-store";

export const DashboardResetButton = ({ disabled }: { disabled?: boolean }) => {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");

  const handleClick = () => {
    const isPrimaryTab = dashboardStore.activeTab?.primary === true;
    const emptyDescriptionKey = dashboardStore.isActiveTabGlobal
      ? "dashboard.reset-confirm-description-global"
      : "dashboard.reset-confirm-description-empty";
    Modal.confirm({
      title: t("dashboard.reset-confirm-title"),
      icon: null,
      content: t(isPrimaryTab ? "dashboard.reset-confirm-description" : emptyDescriptionKey),
      okButtonProps: { danger: true },
      okText: tCommon("actions.reset"),
      cancelText: tCommon("actions.cancel"),
      onOk: () => dashboardStore.resetToDefault(),
    });
  };

  return (
    <Button onClick={handleClick} type="default" disabled={disabled} icon={<ReloadOutlined />}>
      {tCommon("actions.reset")}
    </Button>
  );
};
