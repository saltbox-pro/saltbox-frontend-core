import { getLocalizedText } from "@saltbox/saltbox-frontend-common";

type PolicyTitleTemplate = { title?: unknown; name?: string | null; fun?: string | null };

export function resolvePolicyTitle(
  template: PolicyTitleTemplate | null | undefined,
  language: string,
  fun = template?.fun
) {
  return (
    getLocalizedText(template?.title, language)?.trim() ||
    template?.name?.trim() ||
    fun?.trim() ||
    undefined
  );
}

export function policyLabel(id: string, title?: string) {
  return title ? `${title} · ${id}` : id;
}
