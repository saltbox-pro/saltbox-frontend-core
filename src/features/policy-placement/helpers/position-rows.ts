import type { PolicyRow } from "./placement";

export type PositionRow = {
  id: string;
  policy?: PolicyRow;
  /** Номер в коллекции с учётом черновика. */
  position?: number;
  hidden?: { direction: "↑" | "↓"; count: number };
  children?: PositionRow[];
};

export const DRAFT_ROW_ID = "draft";
export const PREVIEW_SIZE = 5;

type Params = {
  siblings: PolicyRow[];
  /** Индекс в группе, где черновик уже учтён. */
  index: number;
  firstPosition: number;
  withDraft: boolean;
  compact: boolean;
};

export function buildPositionRows({ siblings, index, firstPosition, withDraft, compact }: Params) {
  const total = siblings.length + (withDraft ? 1 : 0);
  const start = compact
    ? Math.max(0, Math.min(index - Math.floor(PREVIEW_SIZE / 2), total - PREVIEW_SIZE))
    : 0;
  const end = compact ? start + PREVIEW_SIZE - (withDraft ? 1 : 0) : siblings.length;
  const items: PositionRow[] = siblings
    .slice(start, end)
    .map((policy) => ({ id: policy.id, policy }));
  if (withDraft) items.splice(index - start, 0, { id: DRAFT_ROW_ID });
  const hiddenAfter = siblings.length - end;
  const rows: PositionRow[] = items.map((row, i) => ({
    ...row,
    position: firstPosition + start + i,
  }));
  if (start > 0) rows.unshift({ id: "before", hidden: { direction: "↑", count: start } });
  if (hiddenAfter > 0) rows.push({ id: "after", hidden: { direction: "↓", count: hiddenAfter } });
  return rows;
}
