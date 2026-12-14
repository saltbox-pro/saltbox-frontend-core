import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { OptionList } from "react-querybuilder";

import {
  getTasksFilterSchema,
  loadExecutionFilterSchema,
  type TasksFilterSchemaOptions,
} from "saltbox-core/shared/constants/filter-schemas";

export function useExecutionFilterSchema(options: TasksFilterSchemaOptions): OptionList {
  const { t } = useTranslation();
  const [filterSchema, setFilterSchema] = useState<OptionList>(() =>
    getTasksFilterSchema(t, options)
  );

  useEffect(() => {
    let cancelled = false;
    setFilterSchema(getTasksFilterSchema(t, options));

    const loadFilterSchema = async () => {
      const schema = await loadExecutionFilterSchema(t, options);
      if (!cancelled) {
        setFilterSchema(schema);
      }
    };

    loadFilterSchema();

    return () => {
      cancelled = true;
    };
  }, [options.executionKind, options.includeSourceType, options.includeTargetCollection, t]);

  return filterSchema;
}
