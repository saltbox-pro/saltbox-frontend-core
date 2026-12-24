import { DisconnectOutlined } from "@ant-design/icons";
import type { TemplateSourcePublicSchema } from "@saltbox/saltbox-core-api-client";
import { Modal, runMutation } from "@saltbox/saltbox-frontend-common";
import { Button, Tooltip } from "antd";
import { observer } from "mobx-react-lite";
import { useTranslation } from "react-i18next";

import { CONFIRM_MODAL_WIDTH } from "saltbox-core/shared/constants/confirm-modal";

import {
  getSourceActionContext,
  isUnplugInProgress,
  isUnplugRequestLoading,
} from "../../shared/helpers/source-action-progress";
import type { SourceActionsPort } from "../../shared/types/source-action";

export type DisconnectSourceButtonProps = {
  source: TemplateSourcePublicSchema;
  actions: SourceActionsPort;
  canUnplug: boolean;
  onAfterClose: () => void;
  disabled?: boolean;
};

export const DisconnectSourceButton = observer(function DisconnectSourceButton({
  source,
  actions,
  canUnplug,
  onAfterClose,
  disabled = false,
}: DisconnectSourceButtonProps) {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");

  const [modalApi, modalContextHolder] = Modal.useModal();
  const actionContext = getSourceActionContext(actions, source.id);

  const unplugProgress = isUnplugInProgress({ ...actionContext, source });
  const unplugRequestLoading = isUnplugRequestLoading(actionContext);
  const isActuallyUnplugging = unplugProgress && canUnplug;
  const showDisconnect = canUnplug || isActuallyUnplugging;
  const isLoading = isActuallyUnplugging || unplugRequestLoading;

  const handleClick = () => {
    const dialog = modalApi.confirm({
      title: t("configuration-templates.source.disconnect-confirm-title"),
      content: t("configuration-templates.source.disconnect-confirm-content", {
        name: source.name,
      }),
      icon: null,
      width: CONFIRM_MODAL_WIDTH,
      styles: { content: { whiteSpace: "pre-line" } },
      okText: tCommon("actions.confirm"),
      cancelText: tCommon("actions.cancel"),
      okButtonProps: { danger: true },
      autoFocusButton: "cancel",
      afterClose: onAfterClose,
      onOk: async () => {
        dialog.update({
          keyboard: false,
          cancelButtonProps: { disabled: true },
          // Сохраняем блокировку до конца анимации закрытия после завершения запроса.
          okButtonProps: { danger: true, loading: true },
        });
        await runMutation({
          run: () => actions.unplugSource(source.id),
          successMessage: t("configuration-templates.source.action.unplug-success", {
            name: source.name,
          }),
          errorMessage: t("configuration-templates.source.action.unplug-error"),
        });
      },
    });
  };

  return (
    <>
      {modalContextHolder}
      {showDisconnect && (
        <Tooltip
          title={t("configuration-templates.source.tooltip.disconnect")}
          trigger={["hover", "focus"]}
        >
          <Button
            danger
            size="small"
            icon={<DisconnectOutlined />}
            disabled={disabled}
            loading={isLoading}
            onClick={handleClick}
          >
            {isLoading
              ? t("configuration-templates.source.status.disconnecting")
              : tCommon("actions.disconnect")}
          </Button>
        </Tooltip>
      )}
    </>
  );
});
