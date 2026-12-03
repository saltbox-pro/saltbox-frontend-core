import { Modal } from "@saltbox/saltbox-frontend-common";
import { type ReactNode, useCallback } from "react";
import { useTranslation } from "react-i18next";

import { CONFIRM_MODAL_WIDTH } from "saltbox-core/shared/constants/confirm-modal";

export function useConfirmDeleteSource(): {
  confirmDeleteSource: (params: { name: string; onOk: () => void | Promise<void> }) => void;
  modalContextHolder: ReactNode;
} {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const [modalApi, modalContextHolder] = Modal.useModal();

  const confirmDeleteSource = useCallback(
    (params: { name: string; onOk: () => void | Promise<void> }) => {
      modalApi.confirm({
        title: t("configuration-templates.source.delete-confirm-title"),
        icon: null,
        width: CONFIRM_MODAL_WIDTH,
        content: t("configuration-templates.source.delete-confirm-content", {
          name: params.name,
        }),
        styles: { content: { whiteSpace: "pre-line" } },
        okText: tCommon("actions.delete"),
        cancelText: tCommon("actions.cancel"),
        okButtonProps: { danger: true },
        onOk: () => Promise.resolve(params.onOk()).catch(() => undefined),
      });
    },
    [modalApi, t, tCommon]
  );

  return { confirmDeleteSource, modalContextHolder };
}
