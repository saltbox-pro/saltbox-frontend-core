import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { buildCollectionFilterOptions } from "saltbox-core/shared/helpers/collection-filter-field";
import { localizeMinionFilterSchema } from "saltbox-core/shared/helpers/localize-minion-filter-schema";
import { buildMasterFilterOptions } from "saltbox-core/shared/helpers/master-filter-field";
import {
  collectionsFlatListStore,
  mastersFilterListStore,
  type CollectionPopoverFilterStore,
  type MinionFilterStore,
} from "saltbox-core/store";

type MinionFilterSchemaLocalizationOptions = {
  excludeCollectionSlug?: string;
};

export const useMinionFilterSchemaLocalization = (
  filterStore: MinionFilterStore | CollectionPopoverFilterStore,
  { excludeCollectionSlug }: MinionFilterSchemaLocalizationOptions = {}
) => {
  const { t } = useTranslation();
  const collections = collectionsFlatListStore.items;
  const masters = mastersFilterListStore.items;

  useEffect(() => {
    collectionsFlatListStore.load();
    mastersFilterListStore.load();
  }, []);

  const collectionOptions = useMemo(
    () => buildCollectionFilterOptions(collections, excludeCollectionSlug),
    [collections, excludeCollectionSlug]
  );

  const masterOptions = useMemo(() => buildMasterFilterOptions(masters), [masters]);

  const filterSchema = useMemo(
    () =>
      localizeMinionFilterSchema(filterStore.rawFilterSchema, t, collectionOptions, masterOptions),
    [filterStore.rawFilterSchema, t, collectionOptions, masterOptions]
  );

  useEffect(() => {
    if (filterSchema.length === 0) {
      return;
    }

    filterStore.updateFilterSchema(filterSchema);
  }, [filterSchema, filterStore]);
};
