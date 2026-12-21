import { Modal } from "@saltbox/saltbox-frontend-common";
import cloneDeep from "lodash-es/cloneDeep";
import isEqual from "lodash-es/isEqual";
import { type FC, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

import { TemplatePickerModal, type PickedTemplate } from "saltbox-core/features/template-picker";
import { ExecutionKind } from "saltbox-core/shared/execution";

import { getTaskTargeting } from "../helpers/get-task-target-mode";
import { getTemplateCacheKey } from "../helpers/get-template-cache-key";
import { useTaskCreateFlow } from "../hooks/use-task-create-flow";
import type { TaskCreationContext } from "../type/types";

import { TaskModal } from "./task-modal";

export type TaskCreateProps = {
  isOpen: boolean;
  context: TaskCreationContext;
  onClose: () => void;
  onTaskCreated: (taskId: string) => void;
};

export const TaskCreate: FC<TaskCreateProps> = ({ isOpen, context, onClose, onTaskCreated }) => {
  const { t } = useTranslation();
  const targeting = getTaskTargeting(context);
  const [initialScope] = useState(() => cloneDeep(targeting));
  const {
    isPickerMounted,
    isPickerModalOpen,
    isTaskModalMounted,
    selectedTemplate,
    modalSession,
    initialDraft,
    handleSelectTemplate,
    handleReturnToTemplatePicker,
    handleReturnedToPicker,
    handleFlowDismissed,
    handlePickerCloseRequest,
    handlePickerAfterClose,
  } = useTaskCreateFlow({ isOpen, onClose });

  const handleTemplatePicked = useCallback(
    (template: PickedTemplate) => {
      handleSelectTemplate({
        kind: "template",
        sourceId: template.sourceId,
        templateId: template.templateId,
        sourceName: template.sourceName,
      });
    },
    [handleSelectTemplate]
  );

  const handleCustomFunctionPicked = useCallback(
    (fun: string) => {
      handleSelectTemplate({ kind: "custom-function", fun });
    },
    [handleSelectTemplate]
  );

  if (!targeting || !isEqual(initialScope, targeting)) {
    return (
      <Modal open={isOpen} onCancel={onClose} footer={null}>
        {t("task-create.invalid-target")}
      </Modal>
    );
  }

  return (
    <>
      {isPickerMounted && (
        <TemplatePickerModal
          mode={context.executionKind === ExecutionKind.Policy ? "policy" : "task"}
          isOpen={isOpen && isPickerModalOpen}
          onClose={handlePickerCloseRequest}
          onAfterClose={handlePickerAfterClose}
          onLeaveFlow={handleFlowDismissed}
          onSelectTemplate={handleTemplatePicked}
          onSelectCustomFunction={handleCustomFunctionPicked}
        />
      )}
      {isOpen && isTaskModalMounted && selectedTemplate && (
        <TaskModal
          key={`${getTemplateCacheKey(selectedTemplate)}-${modalSession}`}
          selection={selectedTemplate}
          context={context}
          initialDraft={initialDraft}
          onReturnedToPicker={handleReturnedToPicker}
          onFlowDismissed={handleFlowDismissed}
          onReturnToTemplatePicker={handleReturnToTemplatePicker}
          onTaskCreated={onTaskCreated}
        />
      )}
    </>
  );
};
