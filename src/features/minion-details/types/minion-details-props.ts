import type { MinionDetailSchema } from "@saltbox/saltbox-core-api-client";

import type { MinionDetailsTabKey } from "../model/tabs";

export interface OnFilterButtonParams {
  name: string;
  value: unknown;
}

export type OnFilterButtonHandler = ((params: OnFilterButtonParams) => void) & {
  canApply: (field: string, value: unknown) => boolean;
  isActive: (field: string, value: unknown) => boolean;
};

export interface MinionDetailsInDrawerProps {
  activeTab: MinionDetailsTabKey;
  onActiveTabChange: (key: MinionDetailsTabKey) => void;
  minion: MinionDetailSchema;
  isMinionRefreshing?: boolean;
  collectionSlug: string;
  onFilterButton?: OnFilterButtonHandler;
  syncUrl?: boolean;
  onRefreshMinion: () => void;
}
