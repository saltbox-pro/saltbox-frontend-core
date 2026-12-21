import type { AppError } from "@saltbox/saltbox-frontend-common";

export function isMutationOutcomeUnknown({ status }: AppError) {
  return status === 0 || status >= 500;
}
