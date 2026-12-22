import { ExclamationCircleFilled, QuestionCircleOutlined } from "@ant-design/icons";
import { Popover } from "@saltbox/saltbox-frontend-common";
import { Flex, Typography } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import styles from "./configuration.module.css";

type Props = {
  field: string;
  description: string;
  warning?: string;
};

export function ParameterHint({ field, description, warning }: Props) {
  const [open, setOpen] = useState(false);
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
  return (
    <Popover
      placement="right"
      trigger={["hover", "focus"]}
      mouseEnterDelay={open ? 0 : undefined}
      open={open}
      onOpenChange={setOpen}
      content={
        <Flex vertical gap="small" className={styles.helpBody}>
          <Typography.Text>{description}</Typography.Text>
          {warning && (
            <div className={styles.consequence}>
              <Flex align="center" gap="small">
                <ExclamationCircleFilled className={styles.pending} />
                <Typography.Text strong>{t("critical")}</Typography.Text>
              </Flex>
              <Typography.Text>{warning}</Typography.Text>
            </div>
          )}
        </Flex>
      }
    >
      <button
        type="button"
        className={styles.helpIcon}
        aria-label={t("help", { field })}
        aria-expanded={open}
        onClick={(event) => {
          event.currentTarget.focus();
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (open && event.key === "Escape") {
            event.stopPropagation();
            setOpen(false);
          }
        }}
      >
        <QuestionCircleOutlined />
      </button>
    </Popover>
  );
}
