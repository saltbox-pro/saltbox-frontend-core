import type { TFunction } from "i18next";
import type { Option, OptionList } from "react-querybuilder";

import {
  COLLECTION_FILTER_FIELD,
  type CollectionFilterOption,
} from "saltbox-core/shared/helpers/collection-filter-field";
import {
  MASTER_FILTER_FIELD,
  type MasterFilterOption,
} from "saltbox-core/shared/helpers/master-filter-field";

const EXTRA_DATA_FIELD_PREFIX = "extra.";

function getFieldLabel(field: Option, t: TFunction): string {
  if (field.name.startsWith(EXTRA_DATA_FIELD_PREFIX)) {
    return t("minions.filter-extra-data-field", {
      path: field.name.slice(EXTRA_DATA_FIELD_PREFIX.length),
      defaultValue: field.label,
    });
  }

  return t(`minions.filter-fields.${field.name}`, { defaultValue: field.label });
}

export function localizeMinionFilterSchema(
  schema: OptionList,
  t: TFunction,
  collectionOptions: CollectionFilterOption[] = [],
  masterOptions: MasterFilterOption[] = []
): OptionList {
  return (schema as Option[]).map((field) => {
    const localized = { ...field, label: getFieldLabel(field, t) };

    if (field.name === COLLECTION_FILTER_FIELD) {
      return { ...localized, type: "multiselect", selectOptions: collectionOptions };
    }

    if (field.name === MASTER_FILTER_FIELD) {
      return { ...localized, type: "multiselect", selectOptions: masterOptions };
    }

    return localized;
  });
}
