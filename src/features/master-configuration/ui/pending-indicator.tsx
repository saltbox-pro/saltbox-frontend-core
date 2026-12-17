import { ClockCircleOutlined } from "@ant-design/icons";
import { Button, Tooltip } from "antd";
import { useTranslation } from "react-i18next";

import { formatValue } from "../helpers/configuration";

import styles from "./configuration.module.css";

export function PendingIndicator({ running }: { running: unknown }) {
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
  const label = t("pendingDetails", { value: formatValue(running) });
  return (
    <Tooltip title={label} trigger={["hover", "focus", "click"]}>
      <Button
        size="small"
        type="text"
        aria-label={label}
        icon={<ClockCircleOutlined className={styles.pending} />}
      />
    </Tooltip>
  );
}
