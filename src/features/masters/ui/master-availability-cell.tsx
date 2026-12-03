import { CheckCircleOutlined, CloseCircleOutlined } from "@ant-design/icons";
import { StatusBadge } from "@saltbox/saltbox-frontend-common";
import { Skeleton, Tooltip } from "antd";
import { useTranslation } from "react-i18next";

import type { MasterAvailability } from "../helpers/map-master-ping-result";

import styles from "./master-availability-cell.module.css";

type MasterAvailabilityCellProps = {
  isAccepted: boolean;
  isPinging: boolean;
  availability?: MasterAvailability;
};

export function MasterAvailabilityCell({
  isAccepted,
  isPinging,
  availability,
}: MasterAvailabilityCellProps) {
  const { t } = useTranslation();

  if (!isAccepted || (!isPinging && !availability)) {
    return null;
  }

  const unavailable = availability?.status === "unavailable";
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

  return unavailable && availability.error ? (
    <Tooltip title={availability.error}>{badge}</Tooltip>
  ) : (
    badge
  );
}
