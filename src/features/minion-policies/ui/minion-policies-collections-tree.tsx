import { FilterActionButton, SearchInput } from "@saltbox/saltbox-frontend-common";
import { Empty, Flex, Spin, Typography, type TreeProps } from "antd";
import clsx from "clsx";
import { observer } from "mobx-react-lite";
import { useEffect, useMemo, useRef, useState, type Key, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { CollectionMinionsCountTag } from "saltbox-core/shared/components/collection-minions-count-tag";
import {
  buildHighlightedCollectionTreeNode,
  collectCollectionTreeMatchedKeys,
  CollectionTreeView,
  filterCollectionTreeMemberNodes,
  filterCollectionTreeNodes,
  mapCollectionTreeNodes,
  withCollectionTreeSelectability,
  type CollectionTreeAntdNode,
} from "saltbox-core/shared/components/collection-tree";
import { flattenTreeNodes } from "saltbox-core/shared/utils/tree-utils";

import type { MinionPoliciesStore } from "../store/minion-policies-store";

import styles from "./minion-policies-tab.module.css";

interface MinionPoliciesCollectionsTreeProps {
  store: MinionPoliciesStore;
  selectedCollectionId: string | null;
  onSelectCollection: (collectionId: string | null) => void;
}

export const MinionPoliciesCollectionsTree = observer(function MinionPoliciesCollectionsTree({
  store,
  selectedCollectionId,
  onSelectCollection,
}: MinionPoliciesCollectionsTreeProps) {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyMemberCollections, setOnlyMemberCollections] = useState(false);
  const [expandedKeys, setExpandedKeys] = useState<Key[]>([]);
  const expandSeedRef = useRef("");

  const treeData = useMemo(
    () =>
      withCollectionTreeSelectability(mapCollectionTreeNodes(store.treeNodes), (node) => {
        const isAvailable = node.isAvailable === true;
        const hasPolicies = (store.policyCountByCollectionId[String(node.key)] ?? 0) > 0;

        return {
          selectable: isAvailable && hasPolicies,
        };
      }),
    [store.policyCountByCollectionId, store.treeNodes]
  );

  const memberFilteredTreeData = useMemo(
    () => (onlyMemberCollections ? filterCollectionTreeMemberNodes(treeData) : treeData),
    [onlyMemberCollections, treeData]
  );

  const displayTreeData = useMemo(() => {
    const filtered =
      filterCollectionTreeNodes(memberFilteredTreeData, searchQuery) ?? memberFilteredTreeData;
    if (!searchQuery.trim()) {
      return filtered;
    }

    const matchedKeys = collectCollectionTreeMatchedKeys(filtered, searchQuery);
    return filtered.map((node) =>
      buildHighlightedCollectionTreeNode(node, searchQuery, matchedKeys)
    );
  }, [memberFilteredTreeData, searchQuery]);

  useEffect(() => {
    const seed = `${store.treeNodes.map((node) => node.id).join(",")}:${searchQuery}:${onlyMemberCollections}`;
    if (expandSeedRef.current === seed) {
      return;
    }

    expandSeedRef.current = seed;
    setExpandedKeys(flattenTreeNodes(displayTreeData).map((node) => node.key));
  }, [displayTreeData, onlyMemberCollections, searchQuery, store.treeNodes]);

  useEffect(() => {
    if (!onlyMemberCollections || !selectedCollectionId) {
      return;
    }

    const visibleKeys = new Set(
      flattenTreeNodes(memberFilteredTreeData).map((node) => String(node.key))
    );
    if (!visibleKeys.has(selectedCollectionId)) {
      onSelectCollection(null);
    }
  }, [memberFilteredTreeData, onlyMemberCollections, onSelectCollection, selectedCollectionId]);

  const titleRender = (node: CollectionTreeAntdNode): ReactNode => {
    const isAvailable = node.isAvailable === true;
    const isMember = node.isMember === true;
    const policyCount = store.policyCountByCollectionId[String(node.key)] ?? 0;
    const hasPolicies = policyCount > 0;

    return (
      <Flex
        align="center"
        gap="small"
        className={clsx({
          [styles.treeNodeUnavailable]: !isAvailable,
          [styles.treeNodeMember]: isAvailable && isMember,
        })}
      >
        <span title={node.titleText}>{node.title ?? node.titleText}</span>
        {hasPolicies && (
          <CollectionMinionsCountTag
            count={policyCount}
            label={t("minions.policies.policies-count", { count: policyCount })}
          />
        )}
      </Flex>
    );
  };

  const handleSelect: NonNullable<TreeProps<CollectionTreeAntdNode>["onSelect"]> = (
    _keys,
    info
  ) => {
    if (!info.node.selectable) {
      return;
    }

    const collectionId = String(info.node.key);
    onSelectCollection(selectedCollectionId === collectionId ? null : collectionId);
  };

  const handleToggleMemberFilter = () => {
    setOnlyMemberCollections((prev) => !prev);
  };

  const hasSearchQuery = searchQuery.trim().length > 0;
  const noVisibleResults =
    displayTreeData.length === 0 &&
    store.treeNodes.length > 0 &&
    (hasSearchQuery || onlyMemberCollections);

  const emptyDescription = hasSearchQuery
    ? t("collection.search-no-results")
    : t("minions.policies.member-collections-empty");
  const memberFilterTitle = t(
    onlyMemberCollections
      ? "minions.policies.filter-member-collections-clear"
      : "minions.policies.filter-member-collections"
  );

  return (
    <Flex vertical className={styles.sidePanel} flex={1}>
      <Flex align="center" justify="space-between" gap="small" className={styles.sidePanelHeader}>
        <Typography.Title level={5} className={styles.sidePanelTitle}>
          {t("minions.policies.collections")}
        </Typography.Title>
        <FilterActionButton
          active={onlyMemberCollections}
          color={onlyMemberCollections ? "primary" : "default"}
          variant={onlyMemberCollections ? "solid" : "outlined"}
          title={memberFilterTitle}
          aria-label={memberFilterTitle}
          aria-pressed={onlyMemberCollections}
          onClick={handleToggleMemberFilter}
        />
      </Flex>
      <SearchInput onSearch={setSearchQuery} />
      <Spin
        wrapperClassName={styles.sidePanelTreeSpin}
        spinning={store.treeLoad.isLoading && store.treeNodes.length > 0}
      >
        <div className={styles.sidePanelTree}>
          {noVisibleResults ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyDescription} />
          ) : (
            <CollectionTreeView
              nowrapTitles
              treeClickableStyle={false}
              loading={store.treeLoad.isLoading && store.treeNodes.length === 0}
              treeData={displayTreeData}
              titleRender={titleRender}
              selectedKeys={selectedCollectionId ? [selectedCollectionId] : []}
              expandedKeys={expandedKeys}
              onExpand={setExpandedKeys}
              onSelect={handleSelect}
            />
          )}
        </div>
      </Spin>
    </Flex>
  );
});
