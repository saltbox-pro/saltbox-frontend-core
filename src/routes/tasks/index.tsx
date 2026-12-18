import { PageHeader } from "@saltbox/saltbox-frontend-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { ExecutionKind } from "saltbox-core/shared/execution";
import { TasksFilterStore } from "saltbox-core/store";
import { ExecutionList } from "saltbox-core/widgets/task/execution-list";

export default function TasksPage() {
  const { t } = useTranslation();
  const [filterStore] = useState(() => new TasksFilterStore([], "tasksFilter"));

  return (
    <>
      <PageHeader title={t("aggregated-tasks.title")} />
      <ExecutionList executionKind={ExecutionKind.Task} filterStore={filterStore} />
    </>
  );
}
