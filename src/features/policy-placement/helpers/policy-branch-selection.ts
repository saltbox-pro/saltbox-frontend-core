import type { PolicyRow } from "./placement";

export function getPolicyBranchSelection(
  rows: Pick<PolicyRow, "id" | "parent_id">[],
  selected: Record<string, boolean>
) {
  const checked = { ...selected };
  const partial = new Set<string>();
  const selectable = new Set(rows.map(({ id }) => id));

  // Core отдаёт родителя раньше детей. В обратном порядке достаточно одного прохода
  // для распространения частичного выбора до корня, включая свёрнутые ветви.
  for (let i = rows.length - 1; i >= 0; i--) {
    const { id, parent_id: parent } = rows[i];
    if (!parent || !selectable.has(parent)) continue;
    if (partial.has(id) || Boolean(selected[id]) !== Boolean(selected[parent])) {
      partial.add(parent);
      delete checked[parent];
    }
  }
  return { checked, partial };
}
