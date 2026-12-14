import type { PolicyMinionForPolicySchema } from "@saltbox/saltbox-core-api-client-next";
import { getLocalizedText } from "@saltbox/saltbox-frontend-common";

export function getPolicyTemplateLabel(
  policy: PolicyMinionForPolicySchema,
  language: string
): string | null {
  const templateTitle = policy.task_template?.title
    ? getLocalizedText(policy.task_template.title, language).trim()
    : "";
  if (templateTitle) {
    return templateTitle;
  }

  const templateName = policy.task_template?.name?.trim();
  if (templateName) {
    return templateName;
  }

  const description = policy.task.description?.trim();
  if (description) {
    return description;
  }

  return null;
}
