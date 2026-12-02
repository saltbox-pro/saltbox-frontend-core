import type { MinionDetailSchema } from "@saltbox/saltbox-core-api-client";
import { ErrorZone } from "@saltbox/saltbox-frontend-common";
import { Splitter } from "antd";
import { observer } from "mobx-react-lite";
import { useEffect, useState } from "react";

import { MinionPoliciesStore } from "../store/minion-policies-store";

import { MinionPoliciesCollectionsTree } from "./minion-policies-collections-tree";
import { MinionPoliciesGroupsPanel } from "./minion-policies-groups-panel";
import styles from "./minion-policies-tab.module.css";

const TREE_WIDTH_PAGE = 400;
const TREE_WIDTH_MIN = 300;
const TREE_WIDTH_MAX = 560;

interface MinionPoliciesTabProps {
  minion: MinionDetailSchema;
  store: MinionPoliciesStore;
  isInDrawer?: boolean;
}

export const MinionPoliciesTab = observer(function MinionPoliciesTab({
  minion,
  store,
  isInDrawer = false,
}: MinionPoliciesTabProps) {
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [treeWidth, setTreeWidth] = useState(isInDrawer ? TREE_WIDTH_MIN : TREE_WIDTH_PAGE);

  useEffect(() => {
    store.ensureLoaded(minion.id);
  }, [minion.id, store]);

  return (
    <Splitter
      className={styles.splitter}
      onResize={(sizes) => {
        const nextWidth = sizes[0];
        if (typeof nextWidth === "number") {
          setTreeWidth(nextWidth);
        }
      }}
    >
      <Splitter.Panel size={treeWidth} min={TREE_WIDTH_MIN} max={TREE_WIDTH_MAX}>
        <ErrorZone level="block" loaders={[store.treeLoad]}>
          <MinionPoliciesCollectionsTree
            store={store}
            selectedCollectionId={selectedCollectionId}
            onSelectCollection={setSelectedCollectionId}
          />
        </ErrorZone>
      </Splitter.Panel>
      <Splitter.Panel min={360}>
        <ErrorZone level="block" loaders={[store.policiesLoad]}>
          <MinionPoliciesGroupsPanel
            store={store}
            minionInnerId={minion.id}
            selectedCollectionId={selectedCollectionId}
          />
        </ErrorZone>
      </Splitter.Panel>
    </Splitter>
  );
});
