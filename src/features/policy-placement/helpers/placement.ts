import { PolicyCondition, type PolicyForCollectionSchema } from "@saltbox/saltbox-core-api-client";

export type PlacementDraft = {
  parent_id: string;
  condition?: PolicyCondition;
  weight: string;
};

export const DEFAULT_POLICY_WEIGHT = 1000;
export const defaultPlacement: PlacementDraft = {
  parent_id: "",
  weight: String(DEFAULT_POLICY_WEIGHT),
};

export function isIntegerText(value: string) {
  return /^[+-]?\d+$/.test(value);
}

export function parseWeight(value = "") {
  if (value === "") return DEFAULT_POLICY_WEIGHT;
  if (!isIntegerText(value)) return undefined;
  const weight = Number(value);
  return Number.isSafeInteger(weight) ? weight : undefined;
}

export function weightForInput(value = "") {
  return String(parseWeight(value) ?? "");
}

export function buildPlacementRequest(draft: PlacementDraft) {
  const weight = parseWeight(draft.weight);
  if (weight === undefined) throw new Error("Invalid policy weight");
  if (!draft.parent_id) return { weight };
  if (draft.condition !== PolicyCondition.Any && draft.condition !== PolicyCondition.OnlySuccess)
    throw new Error("Invalid policy condition");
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

export function weightOf(row: PolicyRow) {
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
