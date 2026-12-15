import { EditOutlined } from "@ant-design/icons";
import type {
  ConfigurationUpdate,
  MasterConfigurationView,
} from "@saltbox/saltbox-core-api-client";
import { Modal } from "@saltbox/saltbox-frontend-common";
import { Alert, Button, Flex, Typography } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { risk } from "../helpers/additional";
import { formatValue, isPendingOperation, isSuccessfulOperation } from "../helpers/configuration";
import {
  changedFields,
  fieldKey,
  invalidValue,
  preview,
  type Changes,
  type Action,
} from "../helpers/editor";

import styles from "./configuration.module.css";

type EditBase = Pick<MasterConfigurationView, "revision" | "edit_token">;
export type Draft = EditBase & { values: Changes };
export type ActionDialog = EditBase & { action: Action };
type Props = {
  dialog?: ActionDialog;
  setDialog: (value?: ActionDialog) => void;
  data: MasterConfigurationView;
  rows: MasterConfigurationView["parameters"];
  masterId: string;
  busy: boolean;
  draft?: Draft;
  setDraft: (draft?: Draft) => void;
  submit: (update: ConfigurationUpdate) => Promise<MasterConfigurationView | undefined>;
};

export function ConfigurationActions({
  data,
  rows,
  masterId,
  busy,
  draft,
  setDraft,
  submit,
  dialog,
  setDialog,
}: Props) {
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
  const { t: tCommon } = useTranslation("common");
  const [closingAction, setClosingAction] = useState<Action>();
  const action = dialog?.action ?? closingAction;
  const closeDialog = () => {
    setClosingAction(dialog?.action);
    setDialog(undefined);
  };

  const values = draft?.values ?? {};
  const conflict = [draft, dialog].some(
    (base) => base && (base.revision !== data.revision || base.edit_token !== data.edit_token)
  );
  const changes = changedFields(rows, values);
  const invalid = rows.some(
    (row) => fieldKey(row) in values && invalidValue(row, values[fieldKey(row)])
  );
  const disabled = busy || !data.editable || conflict || invalid || (!!draft && !changes.length);
  const review = action ? preview(rows, values, action) : [];
  const customKeys = new Set(rows.filter((row) => row.kind === "custom").map(fieldKey));
  const reviewedKeys = new Set(review.map((item) => item.key));
  const warnings = new Set(
    rows
      .filter((row) => reviewedKeys.has(fieldKey(row)))
      .map(risk)
      .filter(Boolean)
  );
  const restart = action === "apply" || action === "save_apply";
  const handleOpen = (next: Action) =>
    setDialog({ action: next, revision: data.revision, edit_token: data.edit_token });
  const handleSubmit = async () => {
    if (!action || !dialog || disabled) return;
    const next = await submit({
      action,
      revision: dialog.revision,
      edit_token: dialog.edit_token,
      operation_id: crypto.randomUUID(),
      changes,
    });
    closeDialog();
    const result = next?.operation?.result;
    if (isSuccessfulOperation(result) || isPendingOperation(result)) setDraft();
  };
  if (!data.editable && !draft && !action) return null;
  return (
    <>
      {draft ? (
        <Flex align="center" gap="small" wrap>
          <Typography.Text type={conflict || invalid ? "danger" : "secondary"}>
            {conflict
              ? t("conflict")
              : invalid
                ? t("invalid")
                : t("changed", { total: changes.length })}
          </Typography.Text>
          <Button disabled={busy} onClick={() => setDraft()}>
            {tCommon("actions.cancel")}
          </Button>
          <Button disabled={disabled} onClick={() => handleOpen("save")}>
            {tCommon("actions.save")}
          </Button>
          <Button disabled={disabled} type="primary" onClick={() => handleOpen("save_apply")}>
            {tCommon("actions.apply")}
          </Button>
        </Flex>
      ) : (
        <Flex gap="small" wrap>
          {data.editable && (
            <Button
              type="primary"
              disabled={busy}
              icon={<EditOutlined />}
              onClick={() =>
                setDraft({ revision: data.revision, edit_token: data.edit_token, values: {} })
              }
            >
              {tCommon("actions.edit")}
            </Button>
          )}
        </Flex>
      )}
      <Modal
        open={!!dialog}
        afterClose={() => setClosingAction(undefined)}
        title={action ? t(restart ? "applyTitle" : "saveTitle") + " · " + masterId : ""}
        onCancel={(event) => {
          if (!event || !busy) closeDialog();
        }}
        onOk={handleSubmit}
        confirmLoading={busy}
        cancelText={tCommon("actions.cancel")}
        okText={tCommon("actions.confirm")}
        okButtonProps={{ disabled }}
        width={580}
      >
        <Flex vertical gap="small">
          {conflict || data.stale ? (
            <Alert
              type={conflict ? "error" : "warning"}
              message={t(conflict ? "conflict" : "stale")}
            />
          ) : (
            <>
              <Typography.Text>{action && t("explain." + action)}</Typography.Text>
              {!!review.length && (
                <ul className={styles.review}>
                  {review.map((item) => (
                    <li key={item.key}>
                      <code>{item.key}</code>
                      <code>
                        {formatValue(item.before)} →{" "}
                        {customKeys.has(item.key) && item.after === null
                          ? t("removeOption")
                          : formatValue(item.after)}
                      </code>
                    </li>
                  ))}
                </ul>
              )}
              {Array.from(warnings, (warning) => (
                <Alert key={warning} type="warning" showIcon message={t("risks." + warning)} />
              ))}
              {restart && <Alert type="warning" showIcon message={t("restartWarning")} />}
            </>
          )}
        </Flex>
      </Modal>
    </>
  );
}
