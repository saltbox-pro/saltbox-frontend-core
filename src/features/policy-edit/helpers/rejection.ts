import type { PolicySafeUpdateSchema } from "@saltbox/saltbox-core-api-client";
import type { AppError } from "@saltbox/saltbox-frontend-common";
import isEqual from "lodash-es/isEqual";

import { values, type Draft } from "./policy-edit";

export type Rejection = { error: AppError; submitted: Draft; patch: PolicySafeUpdateSchema };

export function activeError(
  rejection: Rejection | undefined,
  draft: Draft | undefined,
  patch: PolicySafeUpdateSchema | undefined
) {
  if (!rejection || !draft) return;
  const { error, submitted } = rejection;
  if (error.status !== 422) return error;
  const before = values(submitted);
  const current = values(draft);
  if (!error.validationItems?.length) return isEqual(rejection.patch, patch) ? error : undefined;
  const validationItems = error.validationItems.filter(({ loc }) => {
    const field = loc?.find(
      (name) => typeof name === "string" && (name === "condition" || Object.hasOwn(before, name))
    );
    if (!field) return isEqual(rejection.patch, patch);
    const key = (field === "condition" ? "parent_id" : field) as keyof typeof before;
    return isEqual(before[key], current[key]);
  });
  if (!validationItems.length) return;
  const serverMessage = validationItems.map(({ msg }) => msg).join("; ");
  return { ...error, validationItems, serverMessage };
}
