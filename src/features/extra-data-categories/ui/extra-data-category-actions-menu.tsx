import { DeleteOutlined } from "@ant-design/icons";
import type { ExtraDataCategoryModel } from "@saltbox/saltbox-core-api-client";
import { type ActionDropdownItem, SettingsDropdown } from "@saltbox/saltbox-frontend-common";
import { Flex } from "antd";
import { useTranslation } from "react-i18next";

import { ActionButtonWithTooltip } from "saltbox-core/shared/components/action-button-with-tooltip";

import { useDeleteExtraDataCategoryConfirm } from "../hooks/use-delete-extra-data-category-confirm";

type ExtraDataCategoryActionsMenuProps = {
  category: ExtraDataCategoryModel | null;
  displayName?: string;
  onDeleted?: (category: ExtraDataCategoryModel) => void;
};

export function ExtraDataCategoryActionsMenu({
  category,
  displayName,
  onDeleted,
}: ExtraDataCategoryActionsMenuProps) {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");

  const deleteConfirm = useDeleteExtraDataCategoryConfirm({ category, displayName, onDeleted });

  const isSystem = !!category?.is_system;

  const items: ActionDropdownItem[] = [
    {
      key: "delete-category",
      label: (
        <Flex align="center" gap={8}>
          <DeleteOutlined />
          {tCommon("actions.delete")}
        </Flex>
      ),
      danger: true,
      disabled: !category,
      onClick: deleteConfirm.openConfirm,
    },
  ];

  return (
    <>
      {isSystem ? (
        <ActionButtonWithTooltip
          disabled
          title={t("extra-data-categories.system-category-readonly")}
        >
          <SettingsDropdown disabled />
        </ActionButtonWithTooltip>
      ) : (
        <SettingsDropdown menu={{ items }} disabled={!category} />
      )}
      {deleteConfirm.modalContextHolder}
    </>
  );
}
