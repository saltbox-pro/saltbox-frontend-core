import type { MasterViewSchema } from "@saltbox/saltbox-core-api-client";
import { runMutation } from "@saltbox/saltbox-frontend-common";
import { Form, Input, Modal } from "antd";
import { observer } from "mobx-react-lite";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { mastersStore } from "saltbox-core/store";

import { renameMaster } from "../-api/rename-master";

type RenameMasterModalProps = {
  master: MasterViewSchema;
  onAfterClose: () => void;
};

export const RenameMasterModal = observer(function RenameMasterModal({
  master,
  onAfterClose,
}: RenameMasterModalProps) {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const [form] = Form.useForm();
  const [open, setOpen] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const isListLoading = mastersStore.isLoading;

  const handleClose = () => setOpen(false);

  const handleSave = async ({ title }: { title: string }) => {
    if (!open || isSaving || mastersStore.isLoading) return;
    setIsSaving(true);
    const result = await runMutation({
      run: () => renameMaster(master.id, title.trim()),
      form,
      errorMessage: t("masters.error-on-rename"),
    });
    setIsSaving(false);

    if (result.ok) {
      mastersStore.updateMaster(result.data);
      handleClose();
    }
  };

  return (
    <Modal
      open={open}
      title={t("masters.rename-controller")}
      okText={tCommon("actions.save")}
      cancelText={tCommon("actions.cancel")}
      confirmLoading={isSaving}
      okButtonProps={isListLoading ? { disabled: true, loading: true } : undefined}
      cancelButtonProps={{ disabled: isSaving }}
      closable={!isSaving}
      keyboard={!isSaving}
      maskClosable={!isSaving}
      onCancel={handleClose}
      afterClose={onAfterClose}
      onOk={() => form.submit()}
    >
      <Form
        form={form}
        layout="vertical"
        disabled={isSaving}
        initialValues={{ title: master.title || master.master_id }}
        onFinish={handleSave}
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
});
