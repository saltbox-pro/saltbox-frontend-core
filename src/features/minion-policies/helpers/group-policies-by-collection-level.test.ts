import type {
  CollectionTreeNodeSchema,
  MinionPolicyGroupSchema,
} from "@saltbox/saltbox-core-api-client-next";

import { groupPoliciesByCollectionLevel } from "./group-policies-by-collection-level";

function makeGroup(
  collection: { id: string; slug: string; title: string },
  policyIds: string[]
): MinionPolicyGroupSchema {
  return {
    target_collection: collection,
    policies: policyIds.map((policyId) => ({
      id: `tm-${policyId}`,
      created: "2026-01-01T00:00:00Z",
      modified: "2026-01-01T00:00:00Z",
      obj_id: policyId,
      status: "pending",
      task: {
        id: policyId,
        description: "",
        requirements: [],
      },
      task_template: {
        id: `tpl-${policyId}`,
        title: `Policy ${policyId}`,
        name: `policy_${policyId}`,
      },
    })),
  } as MinionPolicyGroupSchema;
}

describe("groupPoliciesByCollectionLevel", () => {
  it("groups blocks by tree depth and keeps API order within a level", () => {
    const tree: CollectionTreeNodeSchema[] = [
      {
        id: "root",
        title: "Root",
        slug: "root",
        children: [
          {
            id: "linux",
            title: "Linux",
            slug: "linux",
            parent_id: "root",
            children: [
              {
                id: "ubuntu",
                title: "Ubuntu",
                slug: "ubuntu",
                parent_id: "linux",
              },
            ],
          },
          {
            id: "windows",
            title: "Windows",
            slug: "windows",
            parent_id: "root",
          },
        ],
      },
    ];

    const groups = [
      makeGroup({ id: "root", slug: "root", title: "Root" }, ["p-root"]),
      makeGroup({ id: "linux", slug: "linux", title: "Linux" }, ["p-linux"]),
      makeGroup({ id: "windows", slug: "windows", title: "Windows" }, ["p-win"]),
      makeGroup({ id: "ubuntu", slug: "ubuntu", title: "Ubuntu" }, ["p-ubuntu"]),
    ];

    const levels = groupPoliciesByCollectionLevel(groups, tree);

    expect(levels.map((level) => level.level)).toEqual([0, 1, 2]);
    expect(levels[0].blocks.map((block) => block.collectionId)).toEqual(["root"]);
    expect(levels[1].blocks.map((block) => block.collectionId)).toEqual(["linux", "windows"]);
    expect(levels[2].blocks.map((block) => block.collectionId)).toEqual(["ubuntu"]);
  });

  it("falls back to level 0 when collection is missing from the tree", () => {
    const groups = [makeGroup({ id: "orphan", slug: "orphan", title: "Orphan" }, ["p-orphan"])];

    const levels = groupPoliciesByCollectionLevel(groups, []);

    expect(levels).toEqual([
      expect.objectContaining({
        level: 0,
        blocks: [expect.objectContaining({ collectionId: "orphan" })],
      }),
    ]);
  });

  it("skips groups without policies", () => {
    const groups = [
      makeGroup({ id: "root", slug: "root", title: "Root" }, []),
      makeGroup({ id: "linux", slug: "linux", title: "Linux" }, ["p-linux"]),
    ];

    const levels = groupPoliciesByCollectionLevel(groups, [
      {
        id: "root",
        title: "Root",
        slug: "root",
        children: [{ id: "linux", title: "Linux", slug: "linux", parent_id: "root" }],
      },
    ]);

    expect(levels).toHaveLength(1);
    expect(levels[0].level).toBe(1);
    expect(levels[0].blocks).toHaveLength(1);
  });
});
