import { applyValidationErrors, MutationErrorAlert } from "@saltbox/saltbox-frontend-common";
import { Alert, Button, Flex, Form, Skeleton } from "antd";
import { observer } from "mobx-react-lite";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { PolicyPlacementFields, resolvePolicyTitle } from "saltbox-core/features/policy-placement";
import { PolicyMigrationWarning } from "saltbox-core/shared/components/task/policy-migration-warning";
import { PolicyDescription, ExecutionFields } from "saltbox-core/shared/components/task-settings";
import { taskSettingLabels } from "saltbox-core/shared/constants/task-setting-labels";
import { ExecutionStatus, getPolicyConditionLabelKey } from "saltbox-core/shared/execution";
import { asFormFieldsSetter } from "saltbox-core/shared/helpers/as-form-fields-setter";
import { formatDurationDisplay } from "saltbox-core/shared/utils/duration-display";

import { migrationOf, initialDraft, type Draft } from "../helpers/policy-edit";
import type { PolicyEditor } from "../model/policy-editor";

const activeStatuses: readonly ExecutionStatus[] = [
  ExecutionStatus.Running,
  ExecutionStatus.WaitMinions,
  ExecutionStatus.Stopping,
];

type PolicyFormProps = Pick<PolicyEditor, "base" | "draft" | "placement" | "changes"> & {
  editor: PolicyEditor;
  onCancel: () => void;
};

export const PolicyForm = observer(function PolicyForm({
  editor: e,
  base,
  draft,
  placement,
  changes,
  onCancel,
}: PolicyFormProps) {
  const { t, i18n } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const [form] = Form.useForm<Draft>();
  const { writeError, revision } = e;
  const collectionName = base?.target_collection.title || e.slug;
  const focused = useRef(false);
  useEffect(() => {
    if (e.draft) form.setFieldsValue(e.draft);
  }, [form, e, revision]);
  useEffect(() => {
    const items = writeError?.validationItems;
    if (!items) {
      focused.current = false;
      return;
    }
    applyValidationErrors(asFormFieldsSetter(form), writeError);
    if (!focused.current) {
      const first = form.getFieldsError().find((field) => field.errors.length);
      if (first) {
        focused.current = true;
        form.scrollToField(first.name, { focus: true, block: "center" });
      }
    }
    return () => {
      for (const { loc, msg } of items) {
        const name = loc?.at(-1);
        if (name !== "parent_id" && name !== "condition") continue;
        const errors = form.getFieldError(name);
        if (errors.includes(msg))
          form.setFields([{ name, errors: errors.filter((error) => error !== msg) }]);
      }
    };
  }, [form, revision, writeError]);
  const displayValue = (key: keyof typeof taskSettingLabels, value: unknown) => {
    if (key === "retry_delay" && typeof value === "number")
      return formatDurationDisplay({ seconds: value }, t);
    if (value && typeof value === "object" && "parent_id" in value && "condition" in value) {
      if (!value.parent_id) return t("policy-placement.root");
      const label = getPolicyConditionLabelKey(String(value.condition));
      return [value.parent_id, label ? t(label) : value.condition].filter(Boolean).join(" · ");
    }
    return typeof value === "string" ? JSON.stringify(value) : String(value);
  };
  const retry = (
    <Button disabled={e.checking} onClick={() => e.check()}>
      {t("policy-edit.retry")}
    </Button>
  );
  const migration = base && migrationOf(base);
  const proposal = base && initialDraft(base);
  const handleDecision = (keep: boolean) => {
    const pair = {
      parent_id: keep ? proposal.parent_id : "",
      condition: keep ? proposal.condition : undefined,
    };
    form.setFieldsValue(pair);
    e.change({ ...draft, ...pair }, true);
  };
  const issue = e.editing && e.readIssue;
  const disabled = !e.editing || e.locked;
  const showPreview = placement.ready && !e.inconsistent;
  return (
    <Flex vertical gap="middle">
      {issue && <Alert type="error" showIcon message={t(issue)} action={retry} />}
      <Skeleton active loading={!draft && e.checking}>
        {draft && (
          <Form
            form={form}
            name="policy-edit"
            layout="vertical"
            disabled={disabled}
            initialValues={draft}
            onValuesChange={() => e.change({ ...form.getFieldsValue(true) })}
            onFinish={() => e.check(true)}
          >
            <Flex vertical gap="small">
              <PolicyDescription />
              {migration?.blocked && (
                <>
                  <strong>{t("policy-edit.migration")}</strong>
                  <PolicyMigrationWarning migration={migration} />
                  {placement.ready &&
                    proposal.parent_id &&
                    proposal.condition &&
                    e.allowed(proposal.parent_id) && (
                      <>
                        {t("task.dependency.keep-description", {
                          parentId: proposal.parent_id,
                          condition: t(getPolicyConditionLabelKey(proposal.condition)),
                        })}
                        <Button onClick={() => handleDecision(true)}>
                          {t("task.dependency.keep")}
                        </Button>
                      </>
                    )}
                  <Button onClick={() => handleDecision(false)}>
                    {t("task.dependency.detach")}
                  </Button>
                  {changes.deciding && <Alert type="info" message={t("policy-edit.decision")} />}
                </>
              )}
              <PolicyPlacementFields
                existingId={e.id}
                locked={disabled}
                store={placement}
                showPreview={showPreview}
                loadingPreview={e.checking && !showPreview}
                collectionName={collectionName}
                templateTitle={
                  resolvePolicyTitle(base.task_template, i18n.language, base.fun) ?? ""
                }
              />
              {changes.changedTree && activeStatuses.includes(base.status?.type) && (
                <Alert type="info" showIcon message={t("policy-edit.active")} />
              )}
              <ExecutionFields />
              {e.warnings.map((warning) => (
                <Alert
                  key={warning}
                  type="warning"
                  showIcon
                  message={
                    warning === "changed"
                      ? t("policy-placement.changed", {
                          confirmation: t("policy-placement.confirm-save"),
                        })
                      : t("policy-edit." + warning)
                  }
                />
              ))}
              {e.conflicts.map(({ key, server, mine }) => (
                <Alert
                  key={key}
                  type="warning"
                  message={t("policy-edit.conflict", {
                    field: t(taskSettingLabels[key]),
                    server: displayValue(key, server),
                    mine: displayValue(key, mine),
                  })}
                />
              ))}
              {writeError && (
                <MutationErrorAlert error={writeError} fallback={t("policy-edit.failed")} />
              )}
            </Flex>
          </Form>
        )}
      </Skeleton>
      <Flex justify="end" gap="small">
        <Button onClick={onCancel} disabled={disabled}>
          {tCommon("actions.cancel")}
        </Button>
        <Button
          type="primary"
          htmlType="submit"
          form="policy-edit"
          loading={e.checking || e.writing}
          disabled={!e.canSave}
        >
          {tCommon("actions.save")}
        </Button>
      </Flex>
    </Flex>
  );
});
