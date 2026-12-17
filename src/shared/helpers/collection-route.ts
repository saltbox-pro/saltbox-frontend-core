import {
  COLLECTIONS_PATH,
  COLLECTION_TAB_QUERY_PARAM,
  EXTRA_DATA_CATEGORY_QUERY_PARAM,
} from "saltbox-core/shared/constants/collection";

const COLLECTION_SLUG_PATTERN = new RegExp(`^${COLLECTIONS_PATH}/([^/]+)`);
const COLLECTION_PAGE_PATTERN = new RegExp(`^${COLLECTIONS_PATH}/[^/]+/?$`);

export function getCollectionPath(slug: string): string {
  return `${COLLECTIONS_PATH}/${encodeURIComponent(slug)}`;
}

export function matchCollectionSlug(pathname: string): string | null {
  const encodedSlug = pathname.match(COLLECTION_SLUG_PATTERN)?.[1];
  return encodedSlug ? decodeURIComponent(encodedSlug) : null;
}

export function isCollectionPagePath(pathname: string): boolean {
  return COLLECTION_PAGE_PATTERN.test(pathname);
}

export function getCollectionTabPath(
  slug: string,
  tab: string,
  location: Pick<Location, "pathname" | "search">
): string {
  // A client link owns its own tab and plugin parameters.
  const params = new URLSearchParams(
    isCollectionPagePath(location.pathname) ? location.search : ""
  );
  params.set(COLLECTION_TAB_QUERY_PARAM, tab);
  if (tab !== "extra-data") params.delete(EXTRA_DATA_CATEGORY_QUERY_PARAM);
  return `${getCollectionPath(slug)}?${params}`;
}
