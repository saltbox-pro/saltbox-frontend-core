import { notifyAppError, runMutation } from "@saltbox/saltbox-frontend-common";

import { isMutationOutcomeUnknown } from "saltbox-core/shared/helpers/is-mutation-outcome-unknown";

export function runExecutionAction(
  run: () => Promise<unknown>,
  errorMessage: string,
  uncertainMessage: string
) {
  return runMutation({
    run,
    onError: (error) =>
      notifyAppError(error, isMutationOutcomeUnknown(error) ? uncertainMessage : errorMessage),
  });
}
