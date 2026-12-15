import type { TaskTargetMinion } from "@saltbox/saltbox-core-api-client";
import { formatToMongoDB, runMutation } from "@saltbox/saltbox-frontend-common";
import { toJS } from "mobx";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import type { OptionList, RuleGroupType } from "react-querybuilder";

import { exportMinionsCsv } from "../helpers/export-minions-csv";

type MinionsExportByFilters = {
  mode: "filters";
  slug: string;
  searchFilters: RuleGroupType;
  filterSchema?: OptionList;
};

type MinionsExportBySelected = {
  mode: "selected";
  slug: string;
  selectedMinions: TaskTargetMinion[];
};

export type UseMinionsExportOptions = MinionsExportByFilters | MinionsExportBySelected;

export function useMinionsExport(options: UseMinionsExportOptions) {
  const { slug } = options;
  const { t } = useTranslation();
  const { t: tCommon } = useTranslation("common");

  const handleExport = useCallback(async () => {
    if (options.mode === "selected" && options.selectedMinions.length === 0) {
      return false;
    }

    const result = await runMutation({
      run: async () => {
        const query =
          options.mode === "selected"
            ? {
                $or: options.selectedMinions.map(({ salt_master, minion_id }) => ({
                  master: salt_master,
                  minion_id,
                })),
              }
            : formatToMongoDB(toJS(options.searchFilters), toJS(options.filterSchema));

        await exportMinionsCsv(slug, query);
      },
      errorMessage: tCommon("export-to-csv.error", {
        subject: t("minions.export-subject"),
      }),
    });

    return result.ok;
  }, [options, slug, t, tCommon]);

  return { handleExport };
}
