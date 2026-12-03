import { Modal } from "@saltbox/saltbox-frontend-common";
import { type ReactNode, useCallback } from "react";
import { useTranslation } from "react-i18next";

import { CONFIRM_MODAL_WIDTH } from "saltbox-core/shared/constants/confirm-modal";

export type ConfirmDeleteTemplate = (params: {
  title: string;
  onOk: () => void | Promise<void>;
}) => void;

export function useConfirmDeleteTemplate(): {
  confirmDeleteTemplate: ConfirmDeleteTemplate;
  modalContextHolder: ReactNode;
} {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const [modalApi, modalContextHolder] = Modal.useModal();

  const confirmDeleteTemplate = useCallback(
    (params: { title: string; onOk: () => void | Promise<void> }) => {
      modalApi.confirm({
        title: t("configuration-templates.source.template-delete-confirm-title"),
        icon: null,
        width: CONFIRM_MODAL_WIDTH,
        content: t("configuration-templates.source.template-delete-confirm-content", {
          title: params.title,
        }),
        okText: tCommon("actions.delete"),
        cancelText: tCommon("actions.cancel"),
        okButtonProps: { danger: true },
        onOk: () => Promise.resolve(params.onOk()),
      });
    },
    [modalApi, t, tCommon]
  );

  return { confirmDeleteTemplate, modalContextHolder };
}
