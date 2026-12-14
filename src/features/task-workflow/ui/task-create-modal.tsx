import { type CollectionModel, type TaskTargetMinion } from "@saltbox/saltbox-core-api-client";
import {
  type MinionsTaskModalCreatePlugin,
  publish,
  resolvePluginLocalizedLabel,
} from "@saltbox/saltbox-frontend-common";
import { Button } from "antd";
import { type FC, useCallback, useMemo } from "react";
import type { OptionList } from "react-querybuilder";

import {
  TaskCreate,
  PluginRenderData,
  PluginRenderHandlers,
} from "saltbox-core/features/task-create";
import { ExecutionKind } from "saltbox-core/shared/execution";
import { appStore, i18nStore } from "saltbox-core/store";

export type TaskCreateModalProps = {
  isOpen: boolean;
  slug: string;
  collection?: CollectionModel;
  minionList?: TaskTargetMinion[];
  query?: object;
  queryFilterSchema?: OptionList;
  onClose: () => void;
  onTaskCreated: (taskId: string) => void;
};

export const TaskCreateModal: FC<TaskCreateModalProps> = ({
  isOpen,
  slug,
  collection,
  minionList,
  query,
  queryFilterSchema,
  onClose,
  onTaskCreated,
}) => {
  const renderPluginButtons = useCallback(
    (data: PluginRenderData, { onHandoff }: PluginRenderHandlers) => {
      const handleCreateTaskPlugin = (pluginKey: string) => {
        publish("minions.taskmodal.create", {
          action: "create",
          pluginKey,
          taskCreateRequest: data.taskCreateRequest,
          templateDescription: data.templateDescription,
          collectionName: data.collectionName,
        });
        onHandoff();
      };

      const plugins = appStore.pluginsStore?.plugins?.["minions.taskmodal.create"] ?? [];

      return plugins.map((plugin: MinionsTaskModalCreatePlugin) => (
        <Button key={plugin.key} type="default" onClick={() => handleCreateTaskPlugin(plugin.key)}>
          {resolvePluginLocalizedLabel(
            plugin.label ?? plugin.key,
            i18nStore.currentLanguage,
            plugin.key
          )}
        </Button>
      ));
    },
    []
  );

  const context = useMemo(
    () => ({
      executionKind: ExecutionKind.Task,
      slug,
      collection,
      minionList,
      query,
      queryFilterSchema,
      renderPluginButtons,
    }),
    [slug, collection, minionList, query, queryFilterSchema, renderPluginButtons]
  );

  return (
    <>
      {isOpen && (
        <TaskCreate
          isOpen={true}
          context={context}
          onClose={onClose}
          onTaskCreated={onTaskCreated}
        />
      )}
    </>
  );
};
