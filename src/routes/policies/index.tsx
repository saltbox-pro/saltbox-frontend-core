import { PageHeader } from "@saltbox/saltbox-frontend-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { ExecutionKind } from "saltbox-core/shared/execution";
import { TasksFilterStore } from "saltbox-core/store";
import { ExecutionList } from "saltbox-core/widgets/task/execution-list";

export default function PoliciesPage() {
  const { t } = useTranslation();
  const [filterStore] = useState(() => new TasksFilterStore([], "policiesFilter"));

  return (
    <>
      <PageHeader title={t("aggregated-tasks.policies-title")} />
      <ExecutionList executionKind={ExecutionKind.Policy} filterStore={filterStore} />
    </>
  );
}
