import { CheckCircleOutlined, CloseCircleOutlined } from "@ant-design/icons";
import type { MasterViewSchema } from "@saltbox/saltbox-core-api-client-next";
import { StatusBadge } from "@saltbox/saltbox-frontend-common";
import { Skeleton } from "antd";
import { useTranslation } from "react-i18next";

import styles from "./master-availability-cell.module.css";

type MasterAvailabilityCellProps = {
  isAccepted: boolean;
  isPinging: boolean;
  availability?: MasterViewSchema["availability"];
};

export function MasterAvailabilityCell({
  isAccepted,
  isPinging,
  availability,
}: MasterAvailabilityCellProps) {
  const { t } = useTranslation();

  if (!isAccepted) return null;
  if (!availability || availability === "unknown") {
    return <StatusBadge tone="pending">{t("masters.availability-unknown")}</StatusBadge>;
  }

  const unavailable = availability === "unavailable";
  const badge = (
    <StatusBadge
      tone={unavailable ? "danger" : "success"}
      icon={unavailable ? <CloseCircleOutlined /> : <CheckCircleOutlined />}
    >
      {t(unavailable ? "masters.availability-unavailable" : "masters.availability-available")}
    </StatusBadge>
  );

  if (isPinging) {
    return (
      <div className={styles.placeholder}>
        {badge}
        <Skeleton.Input
          active
          block
          rootClassName={styles.skeleton}
          style={{ minWidth: 0, width: "100%", height: "100%" }}
        />
      </div>
    );
  }

  return badge;
}
