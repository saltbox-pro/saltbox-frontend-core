import { Form, Input } from "antd";
import { useTranslation } from "react-i18next";

import { taskSettingLabels } from "saltbox-core/shared/constants/task-setting-labels";

export function PolicyDescription() {
  const { t } = useTranslation();
  return (
    <Form.Item name="description" label={t(taskSettingLabels.description)}>
      <Input.TextArea
        autoSize={{ minRows: 2, maxRows: 5 }}
        placeholder={t("task-settings.description-placeholder")}
      />
    </Form.Item>
  );
}
