import { CheckCircleOutlined, CloseCircleOutlined, MinusCircleOutlined } from "@ant-design/icons";
import { PolicyRequirementResultType } from "@saltbox/saltbox-core-api-client-next";
import { Tag } from "antd";
import { type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { POLICY_CONDITION_LABEL_KEY } from "../helpers/policy-condition-label";

import styles from "./minion-policies-tab.module.css";

type PolicyConditionTagProps = {
  condition: PolicyRequirementResultType | null;
};

type ConditionTagView = {
  color: string;
  icon: ReactNode;
};

const CONDITION_TAG_VIEW: Record<PolicyRequirementResultType, ConditionTagView> = {
  [PolicyRequirementResultType.Any]: {
    color: "default",
    icon: <MinusCircleOutlined />,
  },
  [PolicyRequirementResultType.OnlySuccess]: {
    color: "success",
    icon: <CheckCircleOutlined />,
  },
  [PolicyRequirementResultType.OnlyFailed]: {
    color: "error",
    icon: <CloseCircleOutlined />,
  },
};

export function PolicyConditionTag({ condition }: PolicyConditionTagProps) {
  const { t } = useTranslation();

  if (condition == null) {
    return null;
  }

  const view = CONDITION_TAG_VIEW[condition];
  const label = t(POLICY_CONDITION_LABEL_KEY[condition]);

  return (
    <Tag
      className={styles.policyConditionTag}
      icon={view.icon}
      color={view.color}
      title={label}
      aria-label={label}
    />
  );
}
