import type {
  MinionPolicyGroupSchema,
  PolicyMinionForPolicySchema,
} from "@saltbox/saltbox-core-api-client";

import { buildPolicyTree, type PolicyTreeNode } from "./build-policy-tree";

export type MinionPolicyTableRow = {
  id: string;
  collectionId: string;
  collectionSlug: string;
  collectionTitle: string;
  policy: PolicyMinionForPolicySchema;
  position: number;
  children?: MinionPolicyTableRow[];
};

function mapTreeNode(
  node: PolicyTreeNode,
  collection: {
    id: string;
    slug: string;
    title: string;
    positionOffset: number;
  }
): MinionPolicyTableRow {
  const children = node.children.map((child) => mapTreeNode(child, collection));

  return {
    id: node.policy.id,
    collectionId: collection.id,
    collectionSlug: collection.slug,
    collectionTitle: collection.title,
    policy: node.policy,
    position: collection.positionOffset + node.position,
    children: children.length > 0 ? children : undefined,
  };
}

export function buildPolicyTableRows(groups: MinionPolicyGroupSchema[]): MinionPolicyTableRow[] {
  const rows: MinionPolicyTableRow[] = [];

  let positionOffset = 0;
  for (const group of groups) {
    const policies = group.policies ?? [];
    const collection = {
      id: group.target_collection.id,
      slug: group.target_collection.slug,
      title: group.target_collection.title,
      positionOffset,
    };

    for (const node of buildPolicyTree(policies)) {
      rows.push(mapTreeNode(node, collection));
    }
    // В плоском списке учитываем и скрытых потомков. Для слоёв каждая коллекция передаётся отдельно.
    positionOffset += policies.length;
  }

  return rows;
}
