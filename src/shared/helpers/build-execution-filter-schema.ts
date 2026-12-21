import type { MinionFilterSchema } from "@saltbox/saltbox-core-api-client";
import { defaultListOperators } from "@saltbox/saltbox-frontend-common";
import type { TFunction } from "i18next";
import type { Option } from "react-querybuilder";

import {
  getEntitySourceTypeSelectOptions,
  TASK_SOURCE_TYPE_FILTER_VALUES,
} from "saltbox-core/shared/entity-source";
import {
  ExecutionKind,
  ExecutionStatus,
  getExecutionStatusLabelKey,
} from "saltbox-core/shared/execution";

export type ExecutionFilterSchemaOptions = {
  includeTargetCollection?: boolean;
  includeSourceType?: boolean;
  executionKind?: ExecutionKind;
};

const REUSED_FILTER_FIELD_LABELS: Record<string, { key: string; ns?: "common" }> = {
  created: { key: "fields.created", ns: "common" },
  modified: { key: "fields.modified", ns: "common" },
  "status.type": { key: "fields.status", ns: "common" },
  "user.name": { key: "fields.author", ns: "common" },
  "target_collection.title": { key: "fields.collection-name", ns: "common" },
  "target_collection.slug": { key: "minions.table-collection-key" },
  "task_template.title": { key: "minions.table-task-template-title" },
  "task_template.name": { key: "minions.table-task-template-name" },
  "minions_count.total": { key: "minions.table-total-clients" },
  "minions_count.failed": { key: "minions.table-failed-clients" },
  "source.type": { key: "entity-source.column" },
};

export const getExecutionStatusSelectOptions = (t: TFunction, executionKind?: ExecutionKind) => {
  const statuses = [
    ExecutionStatus.Created,
    ExecutionStatus.Running,
    ExecutionStatus.Stopping,
    ExecutionStatus.Stopped,
    executionKind === ExecutionKind.Policy ? ExecutionStatus.WaitMinions : ExecutionStatus.Finished,
  ];
  return statuses.map((value) => ({ label: t(getExecutionStatusLabelKey(value)), value }));
};

function getExecutionFilterFieldLabel(name: string, fallback: string, t: TFunction): string {
  const reused = REUSED_FILTER_FIELD_LABELS[name];
  if (reused) {
    return t(reused.key, { ns: reused.ns, defaultValue: fallback });
  }

  return t(`execution.filter-fields.${name}`, { defaultValue: fallback });
}

function mapRemoteField(
  field: MinionFilterSchema,
  t: TFunction,
  executionKind?: ExecutionKind
): Option {
  const mapped: Option = {
    name: field.name,
    label: getExecutionFilterFieldLabel(field.name, field.label, t),
    operators: field.operators,
    inputType: field.inputType ?? undefined,
    valueEditorType: field.valueEditorType ?? undefined,
  };

  if (field.name === "status.type") {
    return {
      ...mapped,
      operators: defaultListOperators,
      type: "multiselect",
      selectOptions: getExecutionStatusSelectOptions(t, executionKind),
    };
  }

  if (field.name === "source.type") {
    return {
      ...mapped,
      operators: defaultListOperators,
      type: "multiselect",
      selectOptions: getEntitySourceTypeSelectOptions(TASK_SOURCE_TYPE_FILTER_VALUES, t),
    };
  }

  return mapped;
}

export function buildExecutionFilterSchema(
  remoteSchema: MinionFilterSchema[],
  t: TFunction,
  options: ExecutionFilterSchemaOptions = {}
): Option[] {
  const { includeTargetCollection = false, includeSourceType = false, executionKind } = options;

  return remoteSchema
    .filter((field) => includeTargetCollection || !field.name.startsWith("target_collection."))
    .filter((field) => includeSourceType || field.name !== "source.type")
    .map((field) => mapRemoteField(field, t, executionKind));
}
