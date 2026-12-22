import { Flex } from "antd";

import type { ExecutionKind } from "saltbox-core/shared/execution";
import type { TasksFilterStore } from "saltbox-core/store";
import { ExecutionList } from "saltbox-core/widgets/task/execution-list";

import styles from "./minions-task-view.module.css";

type MinionsTaskViewProps = {
  slug?: string;
  executionKind: ExecutionKind;
  filterStore: TasksFilterStore;
};

export function MinionsTaskView({ slug, executionKind, filterStore }: MinionsTaskViewProps) {
  if (!slug) return null;
  return (
    <Flex className={styles.tabWrapper} vertical>
      <ExecutionList
        key={`${executionKind}:${slug}`}
        collectionSlug={slug}
        executionKind={executionKind}
        filterStore={filterStore}
      />
    </Flex>
  );
}
