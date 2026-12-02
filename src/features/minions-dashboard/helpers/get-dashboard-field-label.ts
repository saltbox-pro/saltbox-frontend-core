import type { TFunction } from "i18next";

export const getDashboardFieldLabel = (
  t: TFunction,
  field: string,
  fallbackLabel: string
): string => {
  if (field === "created") {
    return t("fields.created", { ns: "common", defaultValue: fallbackLabel });
  }

  return t(`dashboard.field-${field}`, { defaultValue: fallbackLabel });
};
