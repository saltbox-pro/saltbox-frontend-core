import { GeneralFilterValuesBodyFieldEnum } from "@saltbox/saltbox-core-api-client";
import {
  CASE_INSENSITIVE_PREFIX,
  escapeRegExp,
  type GetOptionsCallback,
  type GetOptionsPage,
  type OptionItem,
} from "@saltbox/saltbox-frontend-common";

import { MINION_GRAINS_FIELD_PREFIX } from "saltbox-core/shared/helpers/minion-field-cascader";
import { resolveExtraFilterTarget } from "saltbox-core/shared/helpers/minion-filter-field-meta";
import { apiCoreStore } from "saltbox-core/store";

type FilterValuesPage = {
  values: string[];
  total: number;
};

type ExtraFilterTarget = NonNullable<ReturnType<typeof resolveExtraFilterTarget>>;
type GeneralFilterValueField =
  (typeof GeneralFilterValuesBodyFieldEnum)[keyof typeof GeneralFilterValuesBodyFieldEnum];

const GENERAL_FILTER_VALUE_FIELDS = new Set<string>(
  Object.values(GeneralFilterValuesBodyFieldEnum)
);

const inFlightFilterValueRequests = new Map<string, Promise<FilterValuesPage | null>>();

const toEditorOptions = (optionValues: string[]): OptionItem[] =>
  optionValues.map((optionValue) => ({ value: optionValue }));

const toFilterValuesPage = (
  result: { data?: Array<{ value?: unknown }>; total?: number } | undefined
) => ({
  values: (result?.data ?? []).map((item) => String(item.value ?? "")),
  total: result?.total ?? 0,
});

const getRequestKey = (slug: string, field: string, value: unknown, page: GetOptionsPage) =>
  `${slug}::${field}::${String(value ?? "")}::${page.skip}::${page.limit}`;

const buildCaseInsensitiveFieldQuery = (field: string, value: string) => ({
  [field]: {
    $regex: `${CASE_INSENSITIVE_PREFIX}${escapeRegExp(value)}`,
  },
});

const isGeneralFilterValueField = (field: string): field is GeneralFilterValueField =>
  GENERAL_FILTER_VALUE_FIELDS.has(field);

const isIncompleteCustomGrainField = (field: string): boolean =>
  field === MINION_GRAINS_FIELD_PREFIX || field === "grains";

const fetchGrainFilterValues = async (
  slug: string,
  field: string,
  value: string,
  page: GetOptionsPage
): Promise<FilterValuesPage | null> => {
  try {
    const result = await apiCoreStore.filtersApi?.filterValues({
      MinionFilterValuesBody: {
        collection_slug: slug,
        query: buildCaseInsensitiveFieldQuery(field, value),
        field,
        skip: page.skip,
        limit: page.limit,
      },
    });
    return toFilterValuesPage(result);
  } catch {
    return null;
  }
};

const fetchGeneralFilterValues = async (
  slug: string,
  field: GeneralFilterValueField,
  value: string,
  page: GetOptionsPage
): Promise<FilterValuesPage | null> => {
  try {
    const result = await apiCoreStore.filtersApi?.filterGeneralValues({
      GeneralFilterValuesBody: {
        collection_slug: slug,
        query: buildCaseInsensitiveFieldQuery(field, value),
        field,
        skip: page.skip,
        limit: page.limit,
      },
    });
    return toFilterValuesPage(result);
  } catch {
    return null;
  }
};

const fetchExtraFilterValues = async (
  slug: string,
  field: string,
  extraTarget: ExtraFilterTarget,
  value: string,
  page: GetOptionsPage
): Promise<FilterValuesPage | null> => {
  try {
    const result = await apiCoreStore.filtersApi?.filterExtraValues({
      ExtraFilterValuesBody: {
        collection_slug: slug,
        query: buildCaseInsensitiveFieldQuery(field, value),
        field: extraTarget.shortField,
        category_source: extraTarget.extraCategory.source,
        category_name: extraTarget.extraCategory.name,
        skip: page.skip,
        limit: page.limit,
      },
    });
    return toFilterValuesPage(result);
  } catch {
    return null;
  }
};

export const createMinionFilterGetOptions = (slug: string): GetOptionsCallback => {
  return ({ field, value, fieldData, page }, setOptions) => {
    if (page == null) {
      setOptions([], { total: 0 });
      return;
    }

    const normalizedValue = String(value ?? "");
    const requestKey = getRequestKey(slug, field, normalizedValue, page);

    if (isIncompleteCustomGrainField(field)) {
      setOptions([], { total: 0 });
      return;
    }

    let requestPromise = inFlightFilterValueRequests.get(requestKey);
    if (!requestPromise) {
      if (isGeneralFilterValueField(field)) {
        requestPromise = fetchGeneralFilterValues(slug, field, normalizedValue, page);
      } else if (field.startsWith(MINION_GRAINS_FIELD_PREFIX)) {
        requestPromise = fetchGrainFilterValues(slug, field, normalizedValue, page);
      } else {
        const extraTarget = resolveExtraFilterTarget(field, fieldData);
        if (!extraTarget) {
          setOptions([], { total: 0 });
          return;
        }

        requestPromise = fetchExtraFilterValues(slug, field, extraTarget, normalizedValue, page);
      }

      inFlightFilterValueRequests.set(requestKey, requestPromise);
    }

    const resolveOptions = async () => {
      try {
        const result = await requestPromise;
        if (result === null) {
          setOptions([], { failed: true });
          return;
        }

        setOptions(toEditorOptions(result.values), { total: result.total });
      } finally {
        if (inFlightFilterValueRequests.get(requestKey) === requestPromise) {
          inFlightFilterValueRequests.delete(requestKey);
        }
      }
    };

    resolveOptions();
  };
};
