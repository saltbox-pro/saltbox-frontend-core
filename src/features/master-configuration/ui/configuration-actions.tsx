import { EditOutlined, RollbackOutlined } from "@ant-design/icons";
import type {
  ConfigurationUpdate,
  MasterConfigurationView,
} from "@saltbox/saltbox-core-api-client-next";
import { Alert, Button, Flex, Modal, Typography } from "antd";
import { useTranslation } from "react-i18next";

import { risk } from "../helpers/additional";
import { formatValue } from "../helpers/configuration";
import {
  changedFields,
  draftRows,
  fieldKey,
  invalidValue,
  preview,
  type Changes,
  type Action,
} from "../helpers/editor";

import styles from "./configuration.module.css";

export type Draft = { revision: number; values: Changes };
export type ActionDialog = { action: Action; revision: number };
type Props = {
  dialog?: ActionDialog;
  setDialog: (value?: ActionDialog) => void;
  data: MasterConfigurationView;
  masterId: string;
  busy: boolean;
  draft?: Draft;
  setDraft: (draft?: Draft) => void;
  submit: (update: ConfigurationUpdate) => Promise<MasterConfigurationView | undefined>;
};

export function ConfigurationActions({
  data,
  masterId,
  busy,
  draft,
  setDraft,
  submit,
  dialog,
  setDialog,
}: Props) {
  const { t } = useTranslation(undefined, { keyPrefix: "configuration" });
  const action = dialog?.action;

  const values = draft?.values ?? {};
  const stale =
    (draft && data.revision !== draft.revision) || (dialog && dialog.revision !== data.revision);
  const rows = draftRows(data.parameters, values);
  const changes = changedFields(rows, values);
  const invalid = rows.some(
    (row) => fieldKey(row) in values && invalidValue(row, values[fieldKey(row)])
  );
  const permitted = action === "rollback" ? data.can_rollback : data.editable;
  const disabled = busy || !permitted || !!stale || invalid || (!!draft && !changes.length);
  const review = action ? preview(rows, values, action) : [];
  const customKeys = new Set(rows.filter((row) => row.kind === "custom").map(fieldKey));
  const reviewedKeys = new Set(review.map((item) => item.key));
  const warnings = new Set(
    rows
      .filter((row) => reviewedKeys.has(fieldKey(row)))
      .map(risk)
      .filter(Boolean)
  );
  const restart = action === "apply" || action === "save_apply" || action === "rollback";
  const open = (next: Action) => setDialog({ action: next, revision: data.revision });
  const send = async () => {
    if (!action || !dialog || disabled) return;
    const next = await submit({
      action,
      revision: dialog.revision,
      operation_id: crypto.randomUUID(),
      changes,
    });
    setDialog(undefined);
    if (
      next &&
      next.operation &&
      ["saved", "applied", "restarting", "sending", "unknown"].includes(next.operation.result)
    )
      setDraft();
  };
  if (!data.editable && !data.can_rollback && !draft && !dialog) return null;
  return (
    <>
      {draft ? (
        <Flex align="center" gap="small" wrap>
          <Typography.Text type={stale || invalid ? "danger" : "secondary"}>
            {stale
              ? t("conflict")
              : invalid
                ? t("invalid")
                : t("changed", { total: changes.length })}
          </Typography.Text>
          <Button disabled={busy} onClick={() => setDraft()}>
            {t("cancel")}
          </Button>
          <Button disabled={disabled} onClick={() => open("save")}>
            {t("save")}
          </Button>
          <Button disabled={disabled} type="primary" onClick={() => open("save_apply")}>
            {t("save_apply")}
          </Button>
        </Flex>
      ) : (
        <Flex gap="small" wrap>
          {data.can_rollback && (
            <Button disabled={busy} icon={<RollbackOutlined />} onClick={() => open("rollback")}>
              {t("rollback")}
            </Button>
          )}
          {data.editable && (
            <Button
              type="primary"
              disabled={busy}
              icon={<EditOutlined />}
              onClick={() => setDraft({ revision: data.revision, values: {} })}
            >
              {t("edit")}
            </Button>
          )}
        </Flex>
      )}
      <Modal
        open={!!dialog}
        title={action ? t(action) + " · " + masterId : ""}
        onCancel={() => {
          if (!busy) setDialog(undefined);
        }}
        onOk={send}
        confirmLoading={busy}
        cancelText={t("cancel")}
        okText={t("confirm")}
        okButtonProps={{ disabled }}
        width={580}
      >
        <Flex vertical gap="small">
          {stale ? (
            <Alert type="error" message={t("conflict")} />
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
