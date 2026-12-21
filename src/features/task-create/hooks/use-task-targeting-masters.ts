import type { TaskTargetingMasterSchema } from "@saltbox/saltbox-core-api-client";
import { createLoader, type LoadSource } from "@saltbox/saltbox-frontend-common";
import { useEffect, useMemo, useState } from "react";

import type { ExecutionKind } from "saltbox-core/shared/execution";
import { createObjectMemoizer } from "saltbox-core/shared/utils/memoize-object";

import {
  summarizeTargetingMasters,
  type TargetingSummary,
} from "../helpers/summarize-targeting-masters";
import { taskCreationService, type TargetingMastersRequest } from "../service";

type UseTaskTargetingMastersResult = {
  masters: Array<TaskTargetingMasterSchema>;
  loader: LoadSource;
  isLoaded: boolean;
  summary: TargetingSummary;
};

export function useTaskTargetingMasters(
  body: TargetingMastersRequest,
  executionKind: ExecutionKind
): UseTaskTargetingMastersResult {
  const [masters, setMasters] = useState<Array<TaskTargetingMasterSchema>>([]);
  const [memoizeBody] = useState(() => createObjectMemoizer({ deep: true }));
  const stableBody = memoizeBody(body);

  const [loader] = useState(() =>
    createLoader({
      run: (requestBody: TargetingMastersRequest, kind: ExecutionKind) =>
        taskCreationService.loadTargetingMasters(requestBody, kind),
      onSuccess: setMasters,
    })
  );

  useEffect(() => {
    loader.run(stableBody, executionKind).catch(() => undefined);
    return () => loader.resetInitial();
  }, [stableBody, executionKind, loader]);

  const isLoaded = loader.status === "success";

  const summary = useMemo(
    () => summarizeTargetingMasters(isLoaded ? masters : []),
    [isLoaded, masters]
  );

  return { masters: isLoaded ? masters : [], loader, isLoaded, summary };
}
