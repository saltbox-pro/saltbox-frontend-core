import type { TaskTargetMinion } from "@saltbox/saltbox-core-api-client";
import type { OptionList } from "react-querybuilder";

import { type ExecutionKind, type ExecutionModel } from "saltbox-core/shared/execution";
import type { DurationDisplay } from "saltbox-core/shared/utils/duration-display";

export type TaskDetailsData = {
  policyDescription?: string;
  template: {
    title: string;
    saltFunction: string;
  };
  parameters: object | undefined;
  system: {
    executionKind: ExecutionKind;
    batchSize: number;
    maxParallelJobs: number;
    maxRetries: number;
    retryDelay?: DurationDisplay | null;
    ttlJobs?: DurationDisplay | null;
    ttlTask?: DurationDisplay | null;
  };
  target: {
    collection?: string;
    minions?: TaskTargetMinion[];
    isQueryBased?: boolean;
    userQuery?: object;
    userQueryFilterSchema?: OptionList;
    showMinionsDetails?: boolean;
    neverActiveMinionsCount?: number;
  };
  pillars?: ExecutionModel["pillars"];
};
