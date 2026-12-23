import { Col, Form, Row, type FormItemProps } from "antd";
import { useTranslation } from "react-i18next";

import { taskSettingLabels } from "saltbox-core/shared/constants/task-setting-labels";
import { integerErrorKey, parseInteger } from "saltbox-core/shared/helpers/parse-integer";

import { durationPartsToSeconds, retryDelaySeconds, type RetryDelayDraft } from "./duration-parts";
import { executionMinimums, type ExecutionNumberField } from "./execution-values";
import { IntegerInput } from "./integer-input";
import { PolicyRetryDelay } from "./policy-retry-delay";
import { TaskDurationField } from "./task-duration-field";

function integerOrText(value: string) {
  return parseInteger(value) ?? value;
}

export function ExecutionFields({ policy = true }: { policy?: boolean }) {
  const { t } = useTranslation();
  const numberRules = (min: number, required: string): FormItemProps["rules"] => [
    { required: true, message: required },
    ...(policy
      ? [
          {
            validator: async (_: unknown, value: string | number) => {
              if (!Number.isSafeInteger(value)) throw new Error(t(integerErrorKey(value)));
            },
          },
        ]
      : []),
    { type: "number", min, message: t("task-settings.minimum", { min }) },
  ];

  const renderNumberField = (
    name: ExecutionNumberField,
    tooltip: string,
    requiredMessage: string
  ) => {
    const min = executionMinimums[name];
    return (
      <Col span={12}>
        <Form.Item
          name={name}
          normalize={policy ? integerOrText : undefined}
          label={t(taskSettingLabels[name])}
          tooltip={tooltip}
          validateFirst
          rules={numberRules(min, requiredMessage)}
        >
          <IntegerInput policy={policy} min={min} />
        </Form.Item>
      </Col>
    );
  };

  return (
    <>
      <Row gutter={16}>
        {renderNumberField(
          "batch_size",
          t("task-create.batch-size-tooltip"),
          t("task-create.batch-size-error-required")
        )}
        {renderNumberField(
          "max_jobs_count_at_same_time",
          t("task-create.max-parallel-jobs-tooltip"),
          t("task-create.max-parallel-jobs-error-required")
        )}
      </Row>
      <Row gutter={16}>
        {renderNumberField(
          "max_retries",
          t("task-create.max-retries-tooltip"),
          t("task-create.max-retries-error-required")
        )}
        <Col span={12}>
          <Form.Item
            name="retry_delay"
            validateFirst
            label={t(taskSettingLabels.retry_delay)}
            tooltip={t("task-create.retry-delay-tooltip")}
            rules={[
              {
                required: true,
                transform: policy
                  ? (parts?: RetryDelayDraft) => parts?.value
                  : durationPartsToSeconds,
                message: t("task-create.retry-delay-error-required"),
              },
              {
                type: policy ? "integer" : "number",
                min: 0,
                max: policy ? Number.MAX_SAFE_INTEGER : undefined,
                transform: policy ? retryDelaySeconds : durationPartsToSeconds,
                required: true,
                message: t("task-settings.retry-delay"),
              },
            ]}
          >
            {policy ? <PolicyRetryDelay /> : <TaskDurationField />}
          </Form.Item>
        </Col>
      </Row>
    </>
  );
}
