import { getCollectionTabPath } from "./collection-route";

it("leaves a direct client link when selecting a collection tab", () => {
  const client = {
    pathname: "/core/minions/root/abc",
    search: "?tab=file-manager&path=/tmp&file=demo&source=client",
  };
  expect(getCollectionTabPath("root", "statistics", client)).toBe(
    "/core/minions/root?tab=statistics"
  );
});

it("keeps collection parameters and clears the category only when leaving extra data", () => {
  const collection = {
    pathname: "/core/minions/root",
    search: "?tab=extra-data&category=disks&filter=linux",
  };
  expect(getCollectionTabPath("root", "extra-data", collection)).toBe(
    collection.pathname + collection.search
  );
  expect(getCollectionTabPath("root", "list", collection)).toBe(
    "/core/minions/root?tab=list&filter=linux"
  );
});
