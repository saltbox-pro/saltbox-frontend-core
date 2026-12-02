import {
  instanceOfMinionFilterGroup,
  MinionFilterGroup,
  type MinionFilterExtraCategorySchema,
} from "@saltbox/saltbox-core-api-client";

import { getExtraDataFilterShortField } from "saltbox-core/shared/helpers/extra-data-value";

export function readMinionFieldGroup(value: unknown): MinionFilterGroup {
  return instanceOfMinionFilterGroup(value)
    ? (value as MinionFilterGroup)
    : MinionFilterGroup.General;
}

export function readMinionFieldExtraCategory(
  value: unknown
): MinionFilterExtraCategorySchema | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const { source, name } = value as { source?: unknown; name?: unknown };
  return typeof source === "string" && source && typeof name === "string" && name
    ? { source, name }
    : undefined;
}

export function resolveExtraFilterTarget(
  field: string,
  fieldData: unknown
): { extraCategory: MinionFilterExtraCategorySchema; shortField: string } | undefined {
  if (!fieldData || typeof fieldData !== "object") {
    return undefined;
  }

  const extraCategory = readMinionFieldExtraCategory(
    (fieldData as { extra_category?: unknown }).extra_category
  );
  if (!extraCategory) {
    return undefined;
  }

  const shortField = getExtraDataFilterShortField(field, extraCategory.source, extraCategory.name);
  if (!shortField) {
    return undefined;
  }

  return { extraCategory, shortField };
}
