import { ArrowLeftOutlined } from "@ant-design/icons";
import type { PolicyMinionForPolicySchema, PolicyModel } from "@saltbox/saltbox-core-api-client";
import {
  createLoader,
  ErrorZone,
  formatTimeByUserTZ,
  InfoDescriptions,
} from "@saltbox/saltbox-frontend-common";
import { Button, Flex, Skeleton, Typography } from "antd";
import { observer } from "mobx-react-lite";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { MinionTaskStatus } from "saltbox-core/shared/components/minion-task-status";
import { TaskStatusBadge } from "saltbox-core/shared/components/task-status-badge";

import { fetchPolicy } from "../api/fetch-policy";
import { getPolicyMinionId } from "../helpers/get-policy-minion-id";
import { getPolicyTemplateLabel } from "../helpers/policy-title";
import type { MinionPoliciesStore } from "../store/minion-policies-store";

import styles from "./minion-policies-tab.module.css";

interface PolicyDetailsProps {
  assignment: PolicyMinionForPolicySchema;
  onBack: () => void;
}

const PolicyDetails = observer(function PolicyDetails({ assignment, onBack }: PolicyDetailsProps) {
  const { t, i18n } = useTranslation();
  const { t: tCommon } = useTranslation("common");
  const [policy, setPolicy] = useState<PolicyModel>();
  const [loader] = useState(() => createLoader({ run: fetchPolicy, onSuccess: setPolicy }));
  const id = getPolicyMinionId(assignment);

  useEffect(() => {
    const request = new AbortController();
    loader.run(id, request.signal);
    return () => {
      request.abort();
      loader.resetInitial();
    };
  }, [loader, id]);

  return (
    <Flex vertical gap="middle" className={styles.policyDetails}>
      <Flex gap="small" align="center">
        <Button
          autoFocus
          icon={<ArrowLeftOutlined />}
          aria-label={tCommon("actions.back")}
          onClick={onBack}
        />
        <Typography.Text strong>
          {getPolicyTemplateLabel(assignment, i18n.language) || id}
        </Typography.Text>
      </Flex>
      <ErrorZone level="block" loaders={[loader]}>
        {loader.isLoading && <Skeleton active />}
        {policy && (
          <Flex vertical gap="middle">
            <InfoDescriptions
              title={t("minions.policies.client-execution")}
              items={[
                {
                  label: tCommon("fields.status"),
                  children: <MinionTaskStatus status={assignment.status} showIcon />,
                },
                {
                  label: t("task.minions.table-started"),
                  children: assignment.start_last_dt
                    ? formatTimeByUserTZ(assignment.start_last_dt)
                    : undefined,
                },
                {
                  label: t("task.minions.table-finished"),
                  children: assignment.finished_dt
                    ? formatTimeByUserTZ(assignment.finished_dt)
                    : undefined,
                },
              ]}
            />
            <InfoDescriptions
              title={t("minions.policies.table-policy")}
              items={[
                { label: t("minions.table-policy-id"), children: policy.id, copyText: policy.id },
                {
                  label: tCommon("fields.status"),
                  children: <TaskStatusBadge status={policy.status?.type} />,
                },
                { label: t("collection.collection"), children: policy.target_collection.title },
                { label: t("job-modal.function"), children: policy.fun },
                {
                  label: t("minions.policies.table-weight"),
                  children: policy.weight,
                },
                {
                  label: t("minions.policies.description"),
                  children: policy.description,
                },
              ]}
            />
          </Flex>
        )}
      </ErrorZone>
    </Flex>
  );
});

interface MinionPolicyPanelProps {
  store: MinionPoliciesStore;
  children: ReactNode;
}

export const MinionPolicyPanel = observer(function MinionPolicyPanel({
  store,
  children,
}: MinionPolicyPanelProps) {
  const selected = store.selectedPolicy;
  const sourceRef = useRef<HTMLDivElement>(null);
  const previousId = useRef<string | undefined>(undefined);

  useLayoutEffect(() => {
    const id = previousId.current;
    previousId.current = selected?.id;
    const source = sourceRef.current;
    if (!source || !id || selected || document.activeElement !== document.body) return;

    // The source is visible again. Its row may have changed during a refresh.
    const link = Array.from(
      source.querySelectorAll<HTMLButtonElement>("[data-policy-assignment]")
    ).find((button) => button.dataset.policyAssignment === id);
    const target = link ?? source.closest<HTMLElement>('[role="tabpanel"]');
    target?.focus({ preventScroll: true });
  }, [selected]);

  useEffect(() => () => store.closePolicy(), [store]);
  return (
    <>
      <div ref={sourceRef} hidden={!!selected} className={styles.policySource}>
        {children}
      </div>
      {selected && (
        <PolicyDetails
          key={getPolicyMinionId(selected)}
          assignment={selected}
          onBack={store.closePolicy}
        />
      )}
    </>
  );
});
