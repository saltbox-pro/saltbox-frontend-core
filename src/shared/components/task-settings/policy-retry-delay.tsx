import { DURATION_FIELD_UNITS } from "@saltbox/saltbox-frontend-common";
import { Select, Space } from "antd";
import { useTranslation } from "react-i18next";

import { taskSettingLabels } from "saltbox-core/shared/constants/task-setting-labels";

import { DraftNumberInput } from "./draft-number-input";
import { delayForInput, durationInSeconds, type RetryDelayDraft } from "./duration-parts";

type Props = {
  id?: string;
  disabled?: boolean;
  value?: RetryDelayDraft;
  onChange?: (value: RetryDelayDraft) => void;
};

export function PolicyRetryDelay({
  value = durationInSeconds(null),
  onChange,
  disabled,
  ...props
}: Props) {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  return (
    <Space.Compact block>
      <DraftNumberInput
        {...props}
        disabled={disabled}
        min="0"
        value={value.value}
        parser={delayForInput}
        onChange={(text) => onChange?.({ ...value, value: text })}
        style={{ flex: 1 }}
      />
      <Select
        aria-label={t(taskSettingLabels.retry_delay)}
        value={value.unit}
        disabled={disabled}
        options={DURATION_FIELD_UNITS.map((unit) => ({
          value: unit,
          label: tCommon(`duration-input.units.${unit}`),
        }))}
        onChange={(unit) => onChange?.({ ...value, unit })}
        style={{ width: 110 }}
      />
    </Space.Compact>
  );
}
