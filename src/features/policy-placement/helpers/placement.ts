import { PolicyCondition, type PolicyForCollectionSchema } from "@saltbox/saltbox-core-api-client";

import { parseInteger } from "saltbox-core/shared/helpers/parse-integer";

export type PlacementDraft = {
  parent_id: string;
  condition?: PolicyCondition;
  weight: string;
};

export type PolicySettings = PlacementDraft & { description: string };

export const DEFAULT_POLICY_WEIGHT = 1000;
export const defaultPlacement: PlacementDraft = {
  parent_id: "",
  weight: String(DEFAULT_POLICY_WEIGHT),
};

export function policySettingsDraft({
  description,
  parent_id,
  condition,
  weight,
}: Partial<Omit<PolicySettings, "weight">> & { weight?: string | number } = {}): PolicySettings {
  return {
    description: description ?? "",
    parent_id: parent_id ?? defaultPlacement.parent_id,
    condition: condition ?? undefined,
    weight: weight == null ? defaultPlacement.weight : String(weight),
  };
}

export const policyConditions = [
  { value: PolicyCondition.Any, label: "policy-placement.any" },
  { value: PolicyCondition.OnlySuccess, label: "policy-placement.success" },
] as const;

export function conditionForParent(parentId: string, previous?: PolicyCondition) {
  return parentId ? (previous ?? PolicyCondition.Any) : undefined;
}

export function isValidCondition({ parent_id, condition }: PlacementDraft) {
  return !parent_id || policyConditions.some(({ value }) => value === condition);
}

export function parseWeight(value = "") {
  return value === "" ? DEFAULT_POLICY_WEIGHT : parseInteger(value);
}

export function weightForInput(value = "") {
  return String(parseWeight(value) ?? "");
}

export function buildPlacementRequest(draft: PlacementDraft) {
  const weight = parseWeight(draft.weight);
  if (weight === undefined) throw new Error("Invalid policy weight");
  if (!draft.parent_id) return { weight };
  if (!isValidCondition(draft)) throw new Error("Invalid policy condition");
  return { weight, parent_id: draft.parent_id, condition: draft.condition };
}

export type PolicyRow = PolicyForCollectionSchema;

// Core отдаёт строки по уровням. Родитель должен встретиться раньше любого из своих детей.
export function indexPolicies(rows: PolicyRow[]) {
  const byId = new Map<string, PolicyRow>();
  const groups = new Map<string, PolicyRow[]>();
  for (const row of rows) {
    const parent = row.parent_id ?? "";
    if (!row.id || byId.has(row.id) || (parent && !byId.has(parent))) {
      throw new Error("Invalid policy tree");
    }
    byId.set(row.id, row);
    const group = groups.get(parent);
    if (group) group.push(row);
    else groups.set(parent, [row]);
  }
  // При обходе по уровням группы детей идут в порядке родителей из ответа Core.
  // Для родителя без детей тоже нужна позиция его первого будущего ребёнка.
  const firstPosition = new Map<string, number>([["", 1]]);
  let next = 1 + (groups.get("")?.length ?? 0);
  for (const row of rows) {
    firstPosition.set(row.id, next);
    next += groups.get(row.id)?.length ?? 0;
  }
  const position = new Map<string, number>();
  for (const [parentId, group] of groups) {
    const first = firstPosition.get(parentId) ?? 1;
    group.forEach((row, index) => position.set(row.id, first + index));
  }
  return { byId, groups, firstPosition, position };
}

export type PolicyTree = ReturnType<typeof indexPolicies>;

export function weightOf(row: Pick<PolicyRow, "weight">) {
  return row.weight ?? DEFAULT_POLICY_WEIGHT;
}

export function insertionIndex(siblings: PolicyRow[], weight: number) {
  const index = siblings.findIndex((row) => weightOf(row) > weight);
  return index < 0 ? siblings.length : index;
}

// Номер во всей коллекции может сдвинуться из-за другой ветки.
export function samePlacement(before: PolicyRow[], after: PolicyRow[], weight: number) {
  const index = insertionIndex(before, weight);
  return (
    index === insertionIndex(after, weight) &&
    before[index - 1]?.id === after[index - 1]?.id &&
    before[index]?.id === after[index]?.id
  );
}

export function excludedParents(tree: PolicyTree, id: string) {
  const excluded = new Set([id]);
  for (const parent of excluded) {
    for (const child of tree.groups.get(parent) ?? []) excluded.add(child.id);
  }
  return excluded;
}

export function movePolicy(tree: PolicyTree, id: string, draft: PlacementDraft) {
  const row = tree.byId.get(id);
  const weight = parseWeight(draft.weight);
  const parent = draft.parent_id;
  if (
    !row ||
    weight === undefined ||
    (parent && (!tree.byId.has(parent) || excludedParents(tree, id).has(parent)))
  )
    return;
  const groups = new Map(tree.groups);
  const old = row.parent_id ?? "";
  groups.set(
    old,
    (groups.get(old) ?? []).filter((item) => item.id !== id)
  );
  const siblings = [
    ...(groups.get(parent) ?? []),
    { ...row, weight, parent_id: parent || null, condition: draft.condition ?? null },
  ];
  siblings.sort(
    (a, b) =>
      weightOf(a) - weightOf(b) || a.created.localeCompare(b.created) || a.id.localeCompare(b.id)
  );
  groups.set(parent, siblings);
  const rows = [...(groups.get("") ?? [])];
  for (const item of rows) for (const child of groups.get(item.id) ?? []) rows.push(child);
  return indexPolicies(rows);
}

export function positionOf(tree: PolicyTree | undefined, id: string) {
  const row = tree?.byId.get(id);
  if (!row) return;
  const parent = row.parent_id ?? "";
  const group = tree.groups.get(parent);
  const index = group.findIndex((item) => item.id === id);
  return {
    parent,
    index,
    before: group[index - 1]?.id ?? null,
    after: group[index + 1]?.id ?? null,
    weight: weightOf(row),
  };
}
