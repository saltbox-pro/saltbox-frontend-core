import type {
  CollectionTreeNodeSchema,
  MinionPolicyGroupSchema,
} from "@saltbox/saltbox-core-api-client-next";

import { buildPolicyTableRows, type MinionPolicyTableRow } from "./flatten-policy-groups";

export type CollectionPolicyBlock = {
  collectionId: string;
  collectionSlug: string;
  collectionTitle: string;
  level: number;
  rows: MinionPolicyTableRow[];
};

export type CollectionPolicyLevel = {
  level: number;
  blocks: CollectionPolicyBlock[];
};

function buildCollectionDepthById(treeNodes: CollectionTreeNodeSchema[]): Map<string, number> {
  const depthById = new Map<string, number>();

  const walk = (nodes: CollectionTreeNodeSchema[], depth: number) => {
    for (const node of nodes) {
      depthById.set(node.id, depth);
      if (node.children?.length) {
        walk(node.children, depth + 1);
      }
    }
  };

  walk(treeNodes, 0);
  return depthById;
}

export function groupPoliciesByCollectionLevel(
  groups: MinionPolicyGroupSchema[],
  treeNodes: CollectionTreeNodeSchema[]
): CollectionPolicyLevel[] {
  const depthById = buildCollectionDepthById(treeNodes);
  const blocksByLevel = new Map<number, CollectionPolicyBlock[]>();

  for (const group of groups) {
    const policies = group.policies ?? [];
    if (policies.length === 0) {
      continue;
    }

    const collectionId = group.target_collection.id;
    const level = depthById.get(collectionId) ?? 0;
    const rows = buildPolicyTableRows([group]);
    if (rows.length === 0) {
      continue;
    }

    const block: CollectionPolicyBlock = {
      collectionId,
      collectionSlug: group.target_collection.slug,
      collectionTitle: group.target_collection.title,
      level,
      rows,
    };

    const blocks = blocksByLevel.get(level) ?? [];
    blocks.push(block);
    blocksByLevel.set(level, blocks);
  }

  return [...blocksByLevel.entries()]
    .sort(([left], [right]) => left - right)
    .map(([level, blocks]) => ({ level, blocks }));
}
