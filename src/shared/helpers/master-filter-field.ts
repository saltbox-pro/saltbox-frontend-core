import type { MasterViewSchema } from "@saltbox/saltbox-core-api-client";

export const MASTER_FILTER_FIELD = "master";

export type MasterFilterOption = {
  value: string;
  label: string;
};

type MasterListItem = Pick<MasterViewSchema, "master_id" | "title">;

export function buildMasterFilterOptions(
  masters: ReadonlyArray<MasterListItem>
): MasterFilterOption[] {
  return masters
    .map((master) => ({
      value: master.master_id,
      label: master.title,
    }))
    .sort((first, second) => first.label.localeCompare(second.label));
}
