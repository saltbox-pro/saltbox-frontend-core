import type { TFunction } from "i18next";

import type { DashboardCardConfig, DashboardFieldOption } from "../model/dashboard-model";

import { getDashboardFieldLabel } from "./get-dashboard-field-label";

export const getDashboardCardTitle = (
  t: TFunction,
  card: DashboardCardConfig,
  fieldOptions: DashboardFieldOption[]
): string => {
  if (card.kind === "collection-history") {
    return t("dashboard.history-title");
  }
  if (!card.extraCategory) {
    return getDashboardFieldLabel(t, card.field, card.fieldLabel);
  }

  const option = fieldOptions.find((item) => item.source === card.fieldSource);
  return option?.label ?? card.fieldLabel;
};
