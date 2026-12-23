import { InfoCircleOutlined } from "@ant-design/icons";
import {
  Modal,
  SwitchTransitionLayout,
  notify,
  getLocalizedText,
  isMongoQueryEmpty,
} from "@saltbox/saltbox-frontend-common";
import { Button, Flex } from "antd";
import { observer } from "mobx-react-lite";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { PolicyEditor, PolicyDetails, PolicyForm } from "saltbox-core/features/policy-edit";
import { TASK_MODAL_LAYOUT } from "saltbox-core/shared/constants/task-modal";
import { isPolicyExecution } from "saltbox-core/shared/execution";
import {
  useUnsavedChangesCloseGuard,
  type DrawerCloseGuard,
} from "saltbox-core/shared/hooks/useUnsavedChangesCloseGuard";
import type { TaskStore } from "saltbox-core/store";
import { TaskDetails, type TaskDetailsData } from "saltbox-core/widgets/task/task-details";

import styles from "./task-details-modal.module.css";

type TaskDetailsModalProps = {
  taskStore: TaskStore;
};

export const TaskDetailsModal = observer(function TaskDetailsModal({
  taskStore,
}: TaskDetailsModalProps) {
  const { t, i18n } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const { task: current, kind, isPolicy } = taskStore;
  const [open, setOpen] = useState(false);
  const [editor, setEditor] = useState<PolicyEditor>();
  const currentPolicy =
    editor && isPolicyExecution(current) && current.id === editor.id
      ? (editor.base ?? editor.initialPolicy)
      : undefined;
  const task = currentPolicy ?? current;
  const editing = currentPolicy && editor.editing;
  const canClose = !editor?.writing;
  const mode = editing ? "edit" : "details";
  const session = open ? editor : undefined;
  const title = useRef<HTMLSpanElement>(null);
  const guard = useRef<DrawerCloseGuard>(null);
  const holder = useUnsavedChangesCloseGuard({
    closeGuardRef: guard,
    hasUnsavedChanges: open && editing && !editor.locked && editor.dirty,
    onDiscard: () => editor?.cancelPendingCheck(),
  });

  useEffect(() => () => session?.close(), [session]);

  useEffect(() => {
    if (open && editing && document.activeElement === document.body)
      title.current?.focus({ preventScroll: true });
  }, [open, editing, editor?.checking, editor?.writing]);

  const handleEnter = () => {
    const container = title.current?.closest(".ant-modal-wrap");
    if (container) container.scrollTop = 0;
    title.current?.focus({ preventScroll: true });
  };

  const handleOpen = () => {
    if (isPolicy && isPolicyExecution(current)) {
      const next = PolicyEditor.open(current, taskStore, (key, success) =>
        success ? notify.success(t("policy-edit." + key)) : notify.error(t("policy-edit." + key))
      );
      setEditor(next);
    }
    setOpen(true);
  };

  const handleClose = async (returnToDetails = false) => {
    if (!open || editor?.writing) return;
    if (editor?.editing && !editor.locked) {
      editor.cancelPendingCheck();
      if (guard.current && !(await guard.current())) return;
      editor.discard();
    }
    if (!returnToDetails) setOpen(false);
  };

  const detailsData = useMemo<TaskDetailsData | null>(() => {
    if (!task) {
      return null;
    }

    const parameters = {};
    const query = !isPolicy && "target_query" in task ? task.target_query : undefined;

    if (task?.kwarg) {
      parameters["kwarg"] = task.kwarg;
    }

    if (task?.arg) {
      parameters["arg"] = task.arg;
    }

    return {
      policyDescription: isPolicy && isPolicyExecution(task) ? (task.description ?? "") : undefined,
      template: {
        title:
          getLocalizedText(task?.task_template?.title, i18n.language) ||
          task?.task_template?.name ||
          "",
        saltFunction: task.fun,
      },
      parameters,
      system: {
        executionKind: kind,
        batchSize: task?.batch_size,
        maxParallelJobs: task?.max_jobs_count_at_same_time,
        maxRetries: task?.max_retries,
        retryDelay: task?.retry_delay == null ? null : { seconds: task.retry_delay },
        ttlJobs: task.ttl_jobs == null ? null : { seconds: task.ttl_jobs },
        ttlTask: task.ttl_task == null ? null : { seconds: task.ttl_task },
      },
      target: {
        collection: task.target_collection?.title ?? task.target_collection?.slug,
        isQueryBased: !isMongoQueryEmpty(query),
        userQuery: query,
      },
      pillars: task?.pillars,
    };
  }, [task, kind, isPolicy, i18n.language]);

  const content = editing ? (
    <PolicyForm
      editor={editor}
      base={editor.base}
      draft={editor.draft}
      placement={editor.placement}
      changes={editor.changes}
      onCancel={() => handleClose(true)}
    />
  ) : (
    <>
      {currentPolicy && !editor.unknown && (
        <Flex justify="end">
          <Button
            onClick={editor.edit}
            disabled={editor.writing || editor.verifying}
            loading={editor.writing}
          >
            {tCommon("actions.edit")}
          </Button>
        </Flex>
      )}
      {detailsData && (
        <TaskDetails
          data={detailsData}
          showTargetMinions={isPolicy || detailsData.target.isQueryBased}
          policyPosition={
            currentPolicy && (
              <PolicyDetails
                editor={editor}
                policy={currentPolicy}
                placement={editor.placement}
                loading={editor.checking || editor.writing}
                onEdit={editor.edit}
              />
            )
          }
        />
      )}
    </>
  );

  return (
    <>
      <Button icon={<InfoCircleOutlined />} onClick={handleOpen} disabled={!task}>
        {t(isPolicy ? "policy.show-details" : "task.show-details")}
      </Button>

      {holder}
      <Modal
        title={
          <span ref={title} tabIndex={-1}>
            {t(
              editing
                ? "policy-edit.title"
                : isPolicy
                  ? "policy.details-title"
                  : "task.details-title"
            )}
          </span>
        }
        open={open}
        onCancel={() => handleClose()}
        afterClose={() => setEditor(undefined)}
        destroyOnHidden={isPolicy}
        closable={canClose}
        keyboard={canClose}
        maskClosable={canClose}
        {...TASK_MODAL_LAYOUT}
        footer={null}
      >
        <SwitchTransitionLayout
          activeKey={mode}
          className={styles.taskDetailsModal}
          onEnter={handleEnter}
        >
          {() => content}
        </SwitchTransitionLayout>
      </Modal>
    </>
  );
});
