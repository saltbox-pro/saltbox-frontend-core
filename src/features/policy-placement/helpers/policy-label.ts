import { getLocalizedText } from "@saltbox/saltbox-frontend-common";

import type { PolicyRow } from "./placement";

type PolicyTitleTemplate = { title?: unknown; name?: string | null; fun?: string | null };

export function resolvePolicyTitle(
  description: string | null | undefined,
  template: PolicyTitleTemplate | null | undefined,
  language: string
) {
  return (
    description?.trim() ||
    getLocalizedText(template?.title, language) ||
    template?.name?.trim() ||
    template?.fun ||
    undefined
  );
}

export function policyTitle(row: PolicyRow, language: string) {
  return resolvePolicyTitle(row.description, row.task_template, language);
}

export function policyLabel(row: PolicyRow, language: string) {
  const title = policyTitle(row, language);
  return title ? `${title} · ${row.id}` : row.id;
}
