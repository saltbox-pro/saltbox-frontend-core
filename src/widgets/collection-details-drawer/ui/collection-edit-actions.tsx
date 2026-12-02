import { Button, Flex } from "antd";
import { useTranslation } from "react-i18next";

import { ActionButtonWithTooltip } from "saltbox-core/shared/components/action-button-with-tooltip";

interface CollectionEditActionsProps {
  hasUnsavedChanges: boolean;
  isSaving: boolean;
  onReset: () => void;
  onSave: () => void;
}

export function CollectionEditActions({
  hasUnsavedChanges,
  isSaving,
  onReset,
  onSave,
}: CollectionEditActionsProps) {
  const { t: tCommon } = useTranslation("common");

  return (
    <Flex gap="small">
      <Button onClick={onReset} disabled={!hasUnsavedChanges || isSaving}>
        {tCommon("actions.reset")}
      </Button>
      <ActionButtonWithTooltip disabled={!hasUnsavedChanges} title={tCommon("no-changes-to-save")}>
        <Button type="primary" onClick={onSave} loading={isSaving} disabled={!hasUnsavedChanges}>
          {tCommon("actions.save")}
        </Button>
      </ActionButtonWithTooltip>
    </Flex>
  );
}
