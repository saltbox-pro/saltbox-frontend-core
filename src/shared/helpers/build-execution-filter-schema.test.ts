import type { MinionFilterSchema } from "@saltbox/saltbox-core-api-client";

import { ExecutionKind } from "saltbox-core/shared/execution";

import { buildExecutionFilterSchema } from "./build-execution-filter-schema";

const t = ((key: string, options?: { ns?: string; defaultValue?: string }) => {
  const labels: Record<string, string> = {
    "fields.created": "Дата создания",
    "fields.status": "Статус",
    "fields.author": "Автор",
    "fields.collection-name": "Название коллекции",
    "minions.table-collection-key": "Ключ коллекции",
    "minions.table-task-template-title": "Название шаблона",
    "entity-source.column": "Источник",
    "execution.filter-fields.batch_size": "Размер пакета",
    "execution.filter-fields.weight": "Вес",
    "execution.filter-fields.minions_count.busy": "Занятые клиенты",
    "task.created": "Создана",
    "task.running": "Выполняется",
    "task.stopping": "Остановка",
    "task.stopped": "Остановлена",
    "task.finished": "Завершена",
    "task.wait-minions": "Ожидание клиентов",
    "entity-source.type.rest": "Вручную",
    "entity-source.type.scheduler": "Планировщик",
    "entity-source.type.system": "Система",
  };

  return labels[key] ?? options?.defaultValue ?? key;
}) as unknown as Parameters<typeof buildExecutionFilterSchema>[1];

const field = (name: string, label: string): MinionFilterSchema => ({
  name,
  label,
  operators: [{ name: "=", value: "=", label: "=" }],
});

const remoteSchema = [
  field("batch_size", "Batch size"),
  field("target_collection.title", "Collection title"),
  field("target_collection.slug", "Collection slug"),
  field("source.type", "Source type"),
  field("status.type", "Status"),
  field("user.name", "User name"),
  field("created", "Created"),
  field("minions_count.busy", "Busy"),
  field("weight", "Weight"),
];

describe("buildExecutionFilterSchema", () => {
  it("keeps backend fields and localizes their labels", () => {
    expect(
      buildExecutionFilterSchema(remoteSchema, t, {
        includeTargetCollection: true,
        includeSourceType: true,
        executionKind: ExecutionKind.Task,
      }).map((item) => ({ name: item.name, label: item.label }))
    ).toEqual([
      { name: "batch_size", label: "Размер пакета" },
      { name: "target_collection.title", label: "Название коллекции" },
      { name: "target_collection.slug", label: "Ключ коллекции" },
      { name: "source.type", label: "Источник" },
      { name: "status.type", label: "Статус" },
      { name: "user.name", label: "Автор" },
      { name: "created", label: "Дата создания" },
      { name: "minions_count.busy", label: "Занятые клиенты" },
      { name: "weight", label: "Вес" },
    ]);
  });

  it("hides collection and source fields when the page does not show them", () => {
    expect(
      buildExecutionFilterSchema(remoteSchema, t, {
        includeTargetCollection: false,
        includeSourceType: false,
      }).map((item) => item.name)
    ).toEqual([
      "batch_size",
      "status.type",
      "user.name",
      "created",
      "minions_count.busy",
      "weight",
    ]);
  });

  it("keeps status and source as selects and adds wait_minions only for policies", () => {
    const taskSchema = buildExecutionFilterSchema(remoteSchema, t, {
      includeSourceType: true,
      executionKind: ExecutionKind.Task,
    });
    const policySchema = buildExecutionFilterSchema(remoteSchema, t, {
      includeSourceType: true,
      executionKind: ExecutionKind.Policy,
    });

    const taskStatus = taskSchema.find((item) => item.name === "status.type");
    const policyStatus = policySchema.find((item) => item.name === "status.type");
    const source = taskSchema.find((item) => item.name === "source.type");

    expect(taskStatus).toMatchObject({
      type: "multiselect",
      selectOptions: [
        { value: "created", label: "Создана" },
        { value: "running", label: "Выполняется" },
        { value: "stopping", label: "Остановка" },
        { value: "stopped", label: "Остановлена" },
        { value: "finished", label: "Завершена" },
      ],
    });
    expect(policyStatus?.selectOptions).toEqual(
      expect.arrayContaining([{ label: "Ожидание клиентов", value: "wait_minions" }])
    );
    expect(policyStatus?.selectOptions).not.toContainEqual(
      expect.objectContaining({ value: "finished" })
    );
    expect(source).toMatchObject({
      type: "multiselect",
      selectOptions: [
        { label: "Вручную", value: "rest" },
        { label: "Планировщик", value: "scheduler" },
        { label: "Система", value: "system" },
      ],
    });
  });
});
