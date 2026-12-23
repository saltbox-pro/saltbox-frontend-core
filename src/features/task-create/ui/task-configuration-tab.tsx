import { QuestionCircleOutlined } from "@ant-design/icons";
import type { TaskTemplateModel } from "@saltbox/saltbox-core-api-client";
import { type AppError, applyValidationErrors, notify } from "@saltbox/saltbox-frontend-common";
import {
  Button,
  Col,
  Divider,
  Flex,
  Form,
  Row,
  Switch,
  type FormProps,
  Tooltip,
  Checkbox,
} from "antd";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  PolicyPlacementFields,
  policySettingsDraft,
  type PolicyPlacementStore,
} from "saltbox-core/features/policy-placement";
import {
  TaskDurationField,
  PolicyDescription,
  ExecutionFields,
  durationPartsToSeconds,
  parseRetryDelay,
} from "saltbox-core/shared/components/task-settings";
import { MAX_JOB_TTL_SECONDS } from "saltbox-core/shared/constants/job-timeout";
import { asFormFieldsSetter } from "saltbox-core/shared/helpers/as-form-fields-setter";
import { isDefaultTaskTemplate } from "saltbox-core/shared/sls-templates";
import {
  getJobParamsSchemaLayout,
  type JsonSchemaRecord,
  type UiSchemaRecord,
} from "saltbox-core/shared/utils/job-schema-split";
import { resolveTemplateDefaultTtlSeconds } from "saltbox-core/shared/utils/job-ttl-utils";
import { createObjectMemoizer } from "saltbox-core/shared/utils/memoize-object";
import { getTemplateParamsSchema } from "saltbox-core/shared/utils/template-params-schema";

import {
  buildTaskConfigurationFormData,
  resolveTaskSettings,
} from "../helpers/build-task-configuration-form-data";
import { getPolicyTemplateTitle } from "../helpers/get-policy-template-title";
import { taskCreationService } from "../service";
import type {
  TaskConfigurationFormData,
  TaskSettingsFormValues,
  TaskTemplateDraft,
} from "../type/types";

import styles from "./task-configuration-tab.module.css";
import { TaskCreateFooter } from "./task-create-footer";
import { TaskDataForm, type TaskDataFormHandle, type TaskDataFormProps } from "./task-data-form";

export type TaskConfigurationTabProps = {
  template?: TaskTemplateModel;
  initialData?: Partial<TaskConfigurationFormData>;
  initialShowAdvanced?: boolean;
  isPolicy?: boolean;
  placement?: PolicyPlacementStore;
  collectionName?: string;
  review?: { error?: AppError };
  canContinue?: boolean;
  topContent?: ReactNode;
  onSubmit: (data: TaskConfigurationFormData) => void;
  onReturnToTemplatePicker: (draft: TaskTemplateDraft) => void;
};

const memoize = createObjectMemoizer({ deep: true });

export function TaskConfigurationTab({
  template,
  initialData,
  initialShowAdvanced,
  isPolicy = false,
  placement,
  collectionName,
  review,
  canContinue = true,
  topContent,
  onSubmit,
  onReturnToTemplatePicker,
}: TaskConfigurationTabProps) {
  const { t, i18n } = useTranslation();

  const [settingsForm] = Form.useForm<TaskSettingsFormValues>();

  const [showAdvanced, setShowAdvanced] = useState<boolean>(initialShowAdvanced ?? false);

  // Form читает начальные значения только при монтировании.
  const [defaultSettingsFormValues] = useState(() => {
    const settings = taskCreationService.getDefaultConfiguration();
    return isPolicy ? { ...settings, ...policySettingsDraft(initialData?.policy) } : settings;
  });

  const taskDataFormRef = useRef<TaskDataFormHandle>(null);

  useEffect(() => {
    if (initialShowAdvanced == null && isDefaultTaskTemplate(template)) {
      setShowAdvanced(true);
    }
  }, [initialShowAdvanced, template]);

  const paramsSchema = useMemo(
    () => getTemplateParamsSchema(template, i18n.language),
    [template, i18n.language]
  );

  const paramsSchemaLayout = useMemo(
    () =>
      getJobParamsSchemaLayout(
        paramsSchema.jsonSchema as JsonSchemaRecord | undefined,
        paramsSchema.uiSchema as UiSchemaRecord | undefined,
        showAdvanced
      ),
    [paramsSchema, showAdvanced]
  );

  useEffect(() => {
    if (!initialData || !template) {
      return;
    }

    settingsForm.setFieldsValue(
      resolveTaskSettings(initialData, taskCreationService.getDefaultConfiguration())
    );
  }, [settingsForm, initialData, template]);

  useEffect(() => {
    if (!review) return;
    setShowAdvanced(true);
    if (review.error) applyValidationErrors(asFormFieldsSetter(settingsForm), review.error);
    const field = settingsForm.getFieldsError().find((item) => item.errors.length)?.name ?? [
      "parent_id",
    ];
    const frame = requestAnimationFrame(() =>
      settingsForm.scrollToField(field, { focus: true, block: "center", scrollMode: "always" })
    );
    return () => cancelAnimationFrame(frame);
  }, [review, settingsForm]);

  const buildConfigurationFromSettings = (
    settings: Partial<TaskSettingsFormValues>,
    data?: TaskConfigurationFormData["data"]
  ): TaskConfigurationFormData | undefined => {
    if (!template) {
      return undefined;
    }

    return buildTaskConfigurationFormData({
      templateId: template.id,
      settings: {
        ...settings,
        ttl_jobs: settings.ttl_jobs?.value == null ? undefined : settings.ttl_jobs,
        ttl_task: settings.ttl_task?.value == null ? undefined : settings.ttl_task,
      },
      policy: isPolicy ? policySettingsDraft(settings) : undefined,
      data,
      defaults: taskCreationService.getDefaultConfiguration(),
    });
  };

  const handleReturnToTemplatePicker = () => {
    const configuration = buildConfigurationFromSettings(
      settingsForm.getFieldsValue(true),
      taskDataFormRef.current?.getData() ?? initialData?.data ?? {}
    );
    if (!configuration) {
      return;
    }
    onReturnToTemplatePicker({ configuration, showAdvanced });
  };

  const showValidationError = () => {
    notify.error(t("errors.form-validation"));
  };

  const handleFormFinishFailed: FormProps<TaskSettingsFormValues>["onFinishFailed"] = (
    errorInfo
  ) => {
    showValidationError();
    setShowAdvanced(true);

    setTimeout(
      () =>
        settingsForm.scrollToField(errorInfo.errorFields[0].name, {
          focus: true,
          block: "center",
          scrollMode: "always",
        }),
      0
    );
  };

  const handleSubmit = (
    settings: Partial<TaskSettingsFormValues>,
    data: TaskConfigurationFormData["data"]
  ) => {
    if (!canContinue) return;
    const configData = buildConfigurationFromSettings(settings, data);
    if (!configData) {
      return;
    }
    if (isPolicy) {
      const delay = parseRetryDelay(configData.retry_delay);
      if (!delay) return showValidationError();
      configData.retry_delay = { value: delay.value, unit: delay.unit };
    }
    onSubmit(configData);
  };

  const handleFormFinish: FormProps<TaskSettingsFormValues>["onFinish"] = (formValue) => {
    if (!taskDataFormRef.current?.validate()) {
      return;
    }

    handleSubmit(formValue, taskDataFormRef.current?.getData() ?? {});
  };

  const handleTaskDataFinish: TaskDataFormProps["onSubmit"] = async (jsonDataFromForm) => {
    if (!taskDataFormRef.current?.validate()) {
      return;
    }

    try {
      const settingsFormValue = await settingsForm.validateFields();
      handleSubmit(settingsFormValue, jsonDataFromForm);
    } catch (errorInfo) {
      handleFormFinishFailed(errorInfo);
    }
  };

  if (!template) {
    return null;
  }

  return (
    <>
      <Flex vertical>
        <Flex vertical gap="middle">
          {topContent}

          <Form
            className={styles.form}
            form={settingsForm}
            name="task-settings-form"
            id="task-settings-form"
            layout="vertical"
            initialValues={memoize(defaultSettingsFormValues)}
            autoComplete="off"
            onFinish={handleFormFinish}
            onFinishFailed={handleFormFinishFailed}
          >
            <Flex align="center" justify="space-between" gap="small">
              <Flex align="center">
                <Form.Item
                  name="save_pillars_as_default"
                  valuePropName="checked"
                  className={styles.formItem_withoutOffset}
                >
                  <Checkbox>{t("task-create.save-pillars-as-default")}</Checkbox>
                </Form.Item>

                <Tooltip title={t("task-create.save-pillars-as-default-tooltip")}>
                  <QuestionCircleOutlined style={{ color: "#8c8c8c", cursor: "help" }} />
                </Tooltip>
              </Flex>

              <Flex align="center" justify="flex-end" gap="small">
                <span>{t("task-create.advanced-settings")}</span>
                <Switch
                  aria-label={t("task-create.advanced-settings")}
                  checked={showAdvanced}
                  onChange={(checked) => setShowAdvanced(checked)}
                />
              </Flex>
            </Flex>
            <Flex
              vertical
              gap="small"
              style={{ display: showAdvanced ? "flex" : "none" }}
              aria-hidden={!showAdvanced}
            >
              {placement && (
                <>
                  <PolicyDescription />
                  <PolicyPlacementFields
                    templateTitle={getPolicyTemplateTitle(template, i18n.language)}
                    showPreview={showAdvanced}
                    store={placement}
                    collectionName={collectionName ?? placement.slug}
                  />
                </>
              )}
              <ExecutionFields policy={isPolicy} />
              <Row gutter={16}>
                <Col span={12}>
                  <Form.Item
                    name="ttl_jobs"
                    label={t("task-create.ttl")}
                    tooltip={t("task-create.ttl-tooltip")}
                    rules={[
                      {
                        type: "number",
                        transform: durationPartsToSeconds,
                        max: MAX_JOB_TTL_SECONDS,
                        message: t("task-create.ttl-error-max", { max: MAX_JOB_TTL_SECONDS }),
                      },
                    ]}
                  >
                    <TaskDurationField
                      defaultSeconds={resolveTemplateDefaultTtlSeconds(template)}
                      className={styles.formItem}
                    />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item
                    name="ttl_task"
                    rules={[{ type: "integer", min: 1, transform: durationPartsToSeconds }]}
                    label={t(isPolicy ? "policy-create.ttl-task" : "task-create.ttl-task")}
                    tooltip={t(
                      isPolicy ? "policy-create.ttl-task-tooltip" : "task-create.ttl-task-tooltip"
                    )}
                  >
                    <TaskDurationField
                      min={1}
                      placeholder={t("task-create.ttl-task-placeholder")}
                      className={styles.formItem}
                    />
                  </Form.Item>
                </Col>
              </Row>

              <Divider className={styles.divider} />
            </Flex>
          </Form>

          <TaskDataForm
            ref={taskDataFormRef}
            jsonSchema={paramsSchema.jsonSchema}
            uiSchema={paramsSchema.uiSchema}
            displaySchema={paramsSchemaLayout.displaySchema}
            displayUiSchema={paramsSchemaLayout.displayUiSchema}
            visibleSchema={paramsSchemaLayout.visibleSchema}
            isFieldless={paramsSchema.isFieldless}
            isAdvanced={showAdvanced}
            initialData={initialData?.data}
            onSubmit={handleTaskDataFinish}
            onError={showValidationError}
            onRequestAdvanced={() => setShowAdvanced(true)}
          />
        </Flex>

        <TaskCreateFooter>
          <Button onClick={handleReturnToTemplatePicker}>
            {t("task-create.return-to-template-picker")}
          </Button>
          <Button
            type="primary"
            form="task-settings-form"
            disabled={!canContinue}
            key="submit"
            htmlType="submit"
          >
            {t("task-create.next-to-overview")}
          </Button>
        </TaskCreateFooter>
      </Flex>
    </>
  );
}
