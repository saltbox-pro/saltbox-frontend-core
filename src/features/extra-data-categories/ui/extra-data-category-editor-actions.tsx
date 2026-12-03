import { Button, Flex } from "antd";
import { useTranslation } from "react-i18next";

import { ActionButtonWithTooltip } from "saltbox-core/shared/components/action-button-with-tooltip";

type ExtraDataCategoryEditorActionsProps = {
  hasChanges: boolean;
  isSaving: boolean;
  onReset: () => void;
};

export function ExtraDataCategoryEditorActions({
  hasChanges,
  isSaving,
  onReset,
}: ExtraDataCategoryEditorActionsProps) {
  const { t: tCommon } = useTranslation("common");

  return (
    <Flex gap="small">
      <Button onClick={onReset} disabled={!hasChanges || isSaving}>
        {tCommon("actions.reset")}
      </Button>
      <ActionButtonWithTooltip disabled={!hasChanges} title={tCommon("no-changes-to-save")}>
        <Button type="primary" htmlType="submit" loading={isSaving} disabled={!hasChanges}>
          {tCommon("actions.save")}
        </Button>
      </ActionButtonWithTooltip>
    </Flex>
  );
}
