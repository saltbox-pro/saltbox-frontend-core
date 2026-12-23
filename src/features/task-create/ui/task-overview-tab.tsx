import { isMongoQueryEmpty, getLocalizedText } from "@saltbox/saltbox-frontend-common";
import { Button, Flex } from "antd";
import { observer } from "mobx-react-lite";
import { type ReactNode, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { PolicyPosition, type PolicyPlacementStore } from "saltbox-core/features/policy-placement";
import { ExecutionKind } from "saltbox-core/shared/execution";
import { resolveTemplateDefaultTtlSeconds } from "saltbox-core/shared/utils/job-ttl-utils";
import { TaskDetails, type TaskDetailsData } from "saltbox-core/widgets/task/task-details";

import { getPolicyTemplateTitle } from "../helpers/get-policy-template-title";
import { getTaskOverviewParameters } from "../helpers/get-task-overview-parameters";
import { useTaskTargetingMasters } from "../hooks/use-task-targeting-masters";
import { taskCreationService } from "../service";
import type { TaskOverviewData } from "../type/types";

import { TaskCreateFooter } from "./task-create-footer";
import { TaskTargetMasters } from "./task-target-masters";

export type TaskOverviewTabProps = {
  isLoading?: boolean;
  placement?: PolicyPlacementStore;
  overviewData: TaskOverviewData;
  pluginButtons?: ReactNode;
  onBack: () => void;
  onConfirm: () => void;
};

export const TaskOverviewTab = observer(function TaskOverviewTab({
  isLoading = false,
  placement,
  overviewData,
  pluginButtons = [],
  onBack,
  onConfirm,
}: TaskOverviewTabProps) {
  const { t, i18n } = useTranslation();
  const { template, configuration, context } = overviewData;

  const templateInfoExtraItems = useMemo(() => {
    if (!configuration.save_pillars_as_default) {
      return undefined;
    }

    return [
      {
        label: t("task.details.save-pillars-as-default-title"),
        children: t("task.details.save-pillars-as-default-description"),
      },
    ];
  }, [configuration.save_pillars_as_default, t]);

  const targetingMastersBody = useMemo(
    () => taskCreationService.buildTargetingMastersBody(context, template),
    [context, template]
  );

  const targeting = useTaskTargetingMasters(targetingMastersBody, context.executionKind);
  const { neverActiveMinions } = targeting.summary;
  const isPolicy = context.executionKind === ExecutionKind.Policy;

  const parameters = useMemo(
    () => getTaskOverviewParameters(configuration.data, template),
    [configuration.data, template]
  );

  const detailsData = useMemo<TaskDetailsData>(
    () => ({
      policyDescription: configuration.policy?.description,
      template: {
        title: getLocalizedText(template.title, i18n.language) || template.name,
        saltFunction: template.fun,
      },
      parameters,
      system: {
        executionKind: context.executionKind,
        batchSize: configuration.batch_size,
        maxParallelJobs: configuration.max_jobs_count_at_same_time,
        maxRetries: configuration.max_retries,
        retryDelay: configuration.retry_delay,
        ttlJobs: configuration.ttl_jobs ?? { seconds: resolveTemplateDefaultTtlSeconds(template) },
        ttlTask: configuration.ttl_task,
      },
      target: {
        collection: context.collection?.title ?? context.slug,
        minions: context.minionList,
        isQueryBased: !isMongoQueryEmpty(context.query),
        userQuery: context.query,
        userQueryFilterSchema: context.queryFilterSchema,
        neverActiveMinionsCount: neverActiveMinions,
      },
    }),
    [template, configuration, context, i18n.language, neverActiveMinions, parameters]
  );

  return (
    <Flex vertical>
      <Flex vertical gap="large">
        <TaskDetails
          data={detailsData}
          templateInfoExtraItems={templateInfoExtraItems}
          policyPosition={
            placement &&
            configuration.policy && (
              <PolicyPosition
                store={placement}
                collectionName={context.collection?.title ?? context.slug}
                currentTitle={getPolicyTemplateTitle(template, i18n.language)}
                draft={configuration.policy}
              />
            )
          }
        />

        <TaskTargetMasters {...targeting} isPolicy={isPolicy} />
      </Flex>

      <TaskCreateFooter>
        <Button disabled={isLoading} onClick={onBack}>
          {t("task-create.back-to-config")}
        </Button>

        {!isLoading && pluginButtons}

        <Button
          type="primary"
          onClick={onConfirm}
          disabled={!targeting.isLoaded || (placement && !placement.ready)}
          loading={isLoading}
        >
          {t(isPolicy ? "policy-create.create-button" : "task-create.create-button")}
        </Button>
      </TaskCreateFooter>
    </Flex>
  );
});
