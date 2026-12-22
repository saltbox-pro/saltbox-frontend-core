import type { TaskTemplateModel } from "@saltbox/saltbox-core-api-client";

import { resolvePolicyTitle } from "saltbox-core/features/policy-placement";
import { isDefaultTaskTemplate } from "saltbox-core/shared/sls-templates";

export function getPolicyTemplateTitle(template: TaskTemplateModel, language: string) {
  const source = isDefaultTaskTemplate(template) ? { fun: template.fun } : template;
  return resolvePolicyTitle(undefined, source, language) ?? "";
}
