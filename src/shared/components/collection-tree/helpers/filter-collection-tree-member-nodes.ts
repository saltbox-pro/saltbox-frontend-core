import type { CollectionTreeAntdNode } from "../types";

export function filterCollectionTreeMemberNodes(
  nodes: CollectionTreeAntdNode[]
): CollectionTreeAntdNode[] {
  function recurse(node: CollectionTreeAntdNode): CollectionTreeAntdNode | null {
    const filteredChildren = (node.children ?? [])
      .map(recurse)
      .filter((child): child is CollectionTreeAntdNode => child !== null);

    if (node.isMember === true || filteredChildren.length > 0) {
      return {
        ...node,
        children: filteredChildren.length > 0 ? filteredChildren : undefined,
      };
    }

    return null;
  }

  return nodes.map(recurse).filter((node): node is CollectionTreeAntdNode => node !== null);
}
