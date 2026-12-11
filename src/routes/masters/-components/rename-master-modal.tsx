import type { MasterViewSchema } from "@saltbox/saltbox-core-api-client";
import { runMutation } from "@saltbox/saltbox-frontend-common";
import { Form, Input, Modal } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { mastersStore } from "saltbox-core/store";

import { renameMaster } from "../-api/rename-master";

type RenameMasterModalProps = {
  master: MasterViewSchema;
  onClose: () => void;
};

export function RenameMasterModal({ master, onClose }: RenameMasterModalProps) {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const [form] = Form.useForm();
  const [isSaving, setIsSaving] = useState(false);

  const save = async ({ title }: { title: string }) => {
    if (isSaving) return;
    setIsSaving(true);
    const result = await runMutation({
      run: () => renameMaster(master.id, title.trim()),
      form,
      errorMessage: t("masters.error-on-rename"),
    });
    setIsSaving(false);

    if (result.ok) {
      mastersStore.updateMaster(result.data);
      onClose();
    }
  };

  return (
    <Modal
      open
      title={t("masters.rename-controller")}
      okText={tCommon("actions.save")}
      cancelText={tCommon("actions.cancel")}
      confirmLoading={isSaving}
      cancelButtonProps={{ disabled: isSaving }}
      closable={!isSaving}
      keyboard={!isSaving}
      maskClosable={!isSaving}
      onCancel={onClose}
      onOk={() => form.submit()}
    >
      <Form
        form={form}
        layout="vertical"
        disabled={isSaving}
        initialValues={{ title: master.title || master.master_id }}
        onFinish={save}
      >
        <Form.Item
          name="title"
          label={t("masters.controller-title")}
          rules={[
            {
              required: true,
              min: 3,
              transform: (value: string | undefined) => value?.trim(),
              message: t("masters.title-too-short"),
            },
          ]}
        >
          <Input />
        </Form.Item>
      </Form>
    </Modal>
  );
}
