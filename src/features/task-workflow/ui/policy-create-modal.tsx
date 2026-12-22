import { type CollectionModel } from "@saltbox/saltbox-core-api-client";
import { type FC, useMemo } from "react";

import { TaskCreate } from "saltbox-core/features/task-create";
import { ExecutionKind } from "saltbox-core/shared/execution";

export type PolicyCreateModalProps = {
  isOpen: boolean;
  slug: string;
  collection?: CollectionModel;
  onClose: () => void;
  onTaskCreated: (taskId: string) => void;
};

export const PolicyCreateModal: FC<PolicyCreateModalProps> = ({
  isOpen,
  slug,
  collection,
  onClose,
  onTaskCreated,
}) => {
  const context = useMemo(
    () => ({
      executionKind: ExecutionKind.Policy,
      slug,
      collection,
    }),
    [slug, collection]
  );

  return (
    <TaskCreate
      key={slug}
      isOpen={isOpen}
      context={context}
      onClose={onClose}
      onTaskCreated={onTaskCreated}
    />
  );
};
