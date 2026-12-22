import { CheckCircleOutlined, MinusCircleOutlined, WarningOutlined } from "@ant-design/icons";
import { instanceOfPolicyCondition, PolicyCondition } from "@saltbox/saltbox-core-api-client";
import { Tag } from "antd";
import { type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { getPolicyConditionLabelKey } from "saltbox-core/shared/execution";

import styles from "./policy-condition-tag.module.css";

type PolicyConditionTagProps = {
  condition: PolicyCondition | null;
};

type ConditionTagView = {
  color: string;
  icon: ReactNode;
};

const CONDITION_TAG_VIEW: Record<PolicyCondition | "unknown", ConditionTagView> = {
  [PolicyCondition.Any]: { color: "default", icon: <MinusCircleOutlined /> },
  [PolicyCondition.OnlySuccess]: { color: "success", icon: <CheckCircleOutlined /> },
  unknown: { color: "warning", icon: <WarningOutlined /> },
};

export function PolicyConditionTag({ condition }: PolicyConditionTagProps) {
  const { t } = useTranslation();

  if (condition == null) {
    return null;
  }

  const known = instanceOfPolicyCondition(condition);
  const view = CONDITION_TAG_VIEW[known ? condition : "unknown"];
  const label = t(
    (known && getPolicyConditionLabelKey(condition)) || "minions.policies.condition-unknown"
  );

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
