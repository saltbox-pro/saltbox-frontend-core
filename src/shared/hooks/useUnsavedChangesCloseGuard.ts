import { Modal } from "@saltbox/saltbox-frontend-common";
import { type RefObject, useEffect } from "react";
import { useTranslation } from "react-i18next";

export type DrawerCloseGuard = () => Promise<boolean>;

type UseUnsavedChangesCloseGuardParams = {
  closeGuardRef?: RefObject<DrawerCloseGuard | null>;
  hasUnsavedChanges: boolean;
  onDiscard: () => void;
};

export function useUnsavedChangesCloseGuard({
  closeGuardRef,
  hasUnsavedChanges,
  onDiscard,
}: UseUnsavedChangesCloseGuardParams) {
  const { t: tCommon } = useTranslation("common");
  const [modalApi, modalContextHolder] = Modal.useModal();

  useEffect(() => {
    if (!closeGuardRef) return;

    closeGuardRef.current = async () => {
      if (!hasUnsavedChanges) return true;

      return new Promise<boolean>((resolve) => {
        modalApi.confirm({
          title: tCommon("unsaved-changes.title"),
          content: tCommon("unsaved-changes.content"),
          icon: null,
          okText: tCommon("actions.close"),
          cancelText: tCommon("actions.cancel"),
          okButtonProps: { danger: true },
          onOk: () => {
            onDiscard();
            resolve(true);
          },
          onCancel: () => resolve(false),
        });
      });
    };

    return () => {
      closeGuardRef.current = null;
    };
  }, [closeGuardRef, hasUnsavedChanges, modalApi, onDiscard, tCommon]);

  return modalContextHolder;
}
