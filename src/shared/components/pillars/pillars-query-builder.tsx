import {
  SaltBoxOptionsValueEditor,
  SaltBoxQueryBuilderContainer,
} from "@saltbox/saltbox-frontend-common";
import { observer } from "mobx-react-lite";

import type { PillarsFilterStore } from "saltbox-core/store";

export const PillarsQueryBuilder = observer(
  (props: {
    filterStore: PillarsFilterStore;
    onSearchButtonClick?: () => void;
    onResetButtonClick?: () => void;
    searchLoading: boolean;
  }) => {
    return (
      <SaltBoxQueryBuilderContainer
        filterStore={props.filterStore}
        onSearchButtonClick={props.onSearchButtonClick}
        onResetButtonClick={props.onResetButtonClick}
        searchLoading={props.searchLoading}
        controlElements={{
          valueEditor: SaltBoxOptionsValueEditor,
        }}
      />
    );
  }
);
