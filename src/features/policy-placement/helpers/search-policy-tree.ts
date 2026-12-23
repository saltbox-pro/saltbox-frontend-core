import type { PolicyRow, PolicyTree } from "./placement";

export function searchPolicyTree(
  tree: PolicyTree,
  query: string,
  getLabel: (policy: PolicyRow) => string
) {
  const needle = query.trim().toLowerCase();
  if (!needle)
    return { groups: tree.groups, total: tree.byId.size, selectable: tree.byId, hasContext: false };

  const selectable = new Map<string, PolicyRow>();
  let total = 0;
  // Родители в ответе Core всегда идут раньше детей. Сохраняем поддерево каждого совпадения.
  for (const policy of tree.byId.values()) {
    const matches = getLabel(policy).toLowerCase().includes(needle);
    if (matches) total++;
    if (matches || (policy.parent_id && selectable.has(policy.parent_id))) {
      selectable.set(policy.id, policy);
    }
  }

  // Добавляем путь к совпадениям отдельно, чтобы не захватить соседние ветви.
  const visible = new Set(selectable.keys());
  for (const id of visible) {
    const parent = tree.byId.get(id)?.parent_id;
    if (parent) visible.add(parent);
  }

  const groups = new Map<string, PolicyRow[]>();
  for (const [parent, children] of tree.groups) {
    const rows = children.filter((policy) => visible.has(policy.id));
    if (rows.length) groups.set(parent, rows);
  }
  return { groups, total, selectable, hasContext: visible.size > selectable.size };
}
