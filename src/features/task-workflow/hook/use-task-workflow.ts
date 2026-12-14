import { useCallback, useState } from "react";
import { useNavigate } from "react-router";

import { buildExecutionPagePath, ExecutionKind } from "saltbox-core/shared/execution";

type ModalType = "task" | "policy" | null;

export const useTaskWorkflow = () => {
  const navigate = useNavigate();
  const [openedModal, setOpenedModal] = useState<ModalType>(null);

  const openTaskCreate = useCallback(() => {
    setOpenedModal("task");
  }, []);

  const openPolicyCreate = useCallback(() => {
    setOpenedModal("policy");
  }, []);

  const closeModal = useCallback(() => {
    setOpenedModal(null);
  }, []);

  const goToTaskPage = useCallback(
    (taskId: string, slug?: string) => {
      navigate(buildExecutionPagePath(ExecutionKind.Task, taskId, slug));
    },
    [navigate]
  );

  const goToPolicyPage = useCallback(
    (policyId: string, slug?: string) => {
      navigate(buildExecutionPagePath(ExecutionKind.Policy, policyId, slug));
    },
    [navigate]
  );

  return {
    isTaskCreateOpen: openedModal === "task",
    isPolicyCreateOpen: openedModal === "policy",
    openTaskCreate,
    openPolicyCreate,
    closeModal,
    goToTaskPage,
    goToPolicyPage,
  };
};
