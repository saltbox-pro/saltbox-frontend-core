import { Flex, Segmented } from "antd";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { CollectionPolicyTree } from "saltbox-core/features/policy-placement";
import { ExecutionKind } from "saltbox-core/shared/execution";
import type { TasksFilterStore } from "saltbox-core/store";
import { ExecutionList } from "saltbox-core/widgets/task/execution-list";

import styles from "./minions-task-view.module.css";

type MinionsTaskViewProps = {
  slug?: string;
  executionKind: ExecutionKind;
  filterStore: TasksFilterStore;
};

type View = "table" | "tree";

export function MinionsTaskView({ slug, executionKind, filterStore }: MinionsTaskViewProps) {
  const { t } = useTranslation();
  const [view, setView] = useState<View>("table");
  const groupName = useId();
  const switcherRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);

  // Панели таблицы и дерева монтируют разные экземпляры переключателя.
  useLayoutEffect(() => {
    if (!restoreFocus.current) return;
    restoreFocus.current = false;
    switcherRef.current
      ?.querySelector<HTMLInputElement>("input:checked")
      ?.focus({ preventScroll: true });
  }, [view]);

  if (!slug) return null;

  const isPolicy = executionKind === ExecutionKind.Policy;
  const showTree = isPolicy && view === "tree";
  const switcher = isPolicy && (
    <Segmented<View>
      ref={switcherRef}
      name={groupName}
      className={styles.switcher}
      tabIndex={-1}
      value={view}
      onChange={setView}
      onKeyDownCapture={(event) => {
        if (event.key.startsWith("Arrow")) {
          // Segmented сам обрабатывает стрелки. Не переключаем radio ещё раз силами браузера.
          event.preventDefault();
          restoreFocus.current = true;
        }
      }}
      options={[
        { value: "table", label: t("minions.policies.view-table") },
        { value: "tree", label: t("minions.policies.view-tree") },
      ]}
    />
  );

  return (
    <Flex className={styles.tabWrapper} vertical>
      <ExecutionList
        key={`${executionKind}:${slug}`}
        active={!showTree}
        toolbar={switcher}
        collectionSlug={slug}
        executionKind={executionKind}
        filterStore={filterStore}
      />
      {showTree && <CollectionPolicyTree key={slug} slug={slug} toolbar={switcher} />}
    </Flex>
  );
}
