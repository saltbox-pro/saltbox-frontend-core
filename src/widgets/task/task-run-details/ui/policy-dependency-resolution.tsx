import { CheckOutlined, DisconnectOutlined } from "@ant-design/icons";
import { Modal } from "@saltbox/saltbox-frontend-common";
import { Button, Flex, Typography } from "antd";
import { observer } from "mobx-react-lite";
import { useTranslation } from "react-i18next";

import { ExecutionStatus, getPolicyConditionLabelKey } from "saltbox-core/shared/execution";
import type { TaskStore } from "saltbox-core/store";

import { runExecutionAction } from "../helpers/run-execution-action";

const { Paragraph, Text } = Typography;

interface PolicyDependencyResolutionProps {
  taskStore: TaskStore;
}

export const PolicyDependencyResolution = observer(function PolicyDependencyResolution({
  taskStore,
}: PolicyDependencyResolutionProps) {
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const [modalApi, modalContextHolder] = Modal.useModal();
  const { migration, migratedDependency } = taskStore;
  if (!migration?.blocked) return null;

  const policyId = taskStore.task?.id;

  const handleResolve = (keepParent: boolean) => {
    const description =
      keepParent && migratedDependency
        ? t("task.dependency.keep-description", {
            parentId: migratedDependency.parentId,
            condition: t(
              getPolicyConditionLabelKey(migratedDependency.condition) ??
                "minions.policies.condition-unknown"
            ),
          })
        : t("task.dependency.detach-description");

    modalApi.confirm({
      title: t(keepParent ? "task.dependency.keep-title" : "task.dependency.detach-title"),
      content: (
        <>
          <Paragraph>{description}</Paragraph>
          <Paragraph>
            {t(
              taskStore.task?.status?.type === ExecutionStatus.Stopping
                ? "task.dependency.run-after-stopping"
                : "task.dependency.run-manually"
            )}
          </Paragraph>
          {migration.filterRemoved && <Paragraph>{t("task.policy-filter-removed")}</Paragraph>}
          <Text>
            {t(keepParent ? "task.dependency.keep-question" : "task.dependency.detach-question", {
              policyId,
            })}
          </Text>
        </>
      ),
      icon: null,
      okText: tCommon("actions.confirm"),
      cancelText: tCommon("actions.cancel"),
      okButtonProps: { danger: true },
      maskClosable: false,
      onOk: () =>
        runExecutionAction(
          () => taskStore.resolveDependencies(keepParent),
          t("task.dependency.resolve-error"),
          t("task.action-uncertain")
        ),
    });
  };

  return (
    <Flex gap={8} wrap>
      {modalContextHolder}
      {migratedDependency && (
        <Button
          icon={<CheckOutlined />}
          disabled={!taskStore.canResolveDependencies}
          loading={taskStore.isResolveDependenciesLoading}
          onClick={() => handleResolve(true)}
        >
          {t("task.dependency.keep")}
        </Button>
      )}
      <Button
        icon={<DisconnectOutlined />}
        disabled={!taskStore.canResolveDependencies}
        loading={taskStore.isResolveDependenciesLoading}
        onClick={() => handleResolve(false)}
      >
        {t(migratedDependency ? "task.dependency.detach" : "task.dependency.confirm-none")}
      </Button>
    </Flex>
  );
});
