import {
  SaltBoxQueryBuilderContainer,
  SaltBoxJobValueEditor,
} from "@saltbox/saltbox-frontend-common";
import { observer } from "mobx-react-lite";

import { TasksFilterStore } from "saltbox-core/store";

export const TasksQueryBuilder = observer(
  (props: {
    filterStore: TasksFilterStore;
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
          valueEditor: SaltBoxJobValueEditor,
        }}
      />
    );
  }
);
