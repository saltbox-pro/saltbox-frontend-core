import {
  canApplyFilterByValue,
  hasFilterByValue,
  type FilterFieldOptions,
} from "@saltbox/saltbox-frontend-common";
import { observer } from "mobx-react-lite";
import { type ComponentProps, useMemo } from "react";

import {
  type OnFilterButtonHandler,
  type OnFilterButtonParams,
} from "saltbox-core/features/minion-details";
import type { MinionFilterStore } from "saltbox-core/store";
import { MinionDetailsDrawer } from "saltbox-core/widgets/minion-details-drawer";

type MinionDetailsDrawerWithFilterProps = {
  drawer: ComponentProps<typeof MinionDetailsDrawer>["drawer"];
  filterStore: MinionFilterStore;
  canFilterByValue: boolean;
  applyFilter: (fieldName: string, value: unknown) => void;
  getFieldOptions: (field: string) => FilterFieldOptions;
};

export const MinionDetailsDrawerWithFilter = observer(function MinionDetailsDrawerWithFilter({
  drawer,
  filterStore,
  canFilterByValue,
  applyFilter,
  getFieldOptions,
}: MinionDetailsDrawerWithFilterProps) {
  const { filtersRevision } = filterStore;

  const drawerFilterButton = useMemo(() => {
    const apply = ((params: OnFilterButtonParams) => {
      applyFilter(params.name, params.value);
    }) as OnFilterButtonHandler;

    apply.canApply = (field: string, value: unknown) =>
      canApplyFilterByValue(filterStore, field, value, getFieldOptions(field));
    apply.isActive = (field: string, value: unknown) =>
      hasFilterByValue(filterStore, field, value, getFieldOptions(field));

    return apply;
  }, [applyFilter, filterStore, filtersRevision, getFieldOptions]);

  return (
    <MinionDetailsDrawer
      drawer={drawer}
      onFilterButton={canFilterByValue ? drawerFilterButton : undefined}
    />
  );
});
