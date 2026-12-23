import { MenuFoldOutlined, MenuUnfoldOutlined } from "@ant-design/icons";
import { MatIcon, type MatIconProps } from "@saltbox/saltbox-frontend-common";
import { Button, Tabs, Tooltip, type TabsProps } from "antd";
import clsx from "clsx";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { groupMinionDetailsTabs } from "../../model/tabs";

import styles from "./minion-details.module.css";

const tabIcons: Record<string, MatIconProps["icon"]> = {
  dashboard: "speed",
  policies: "verified_user",
  "job-returns": "format_list_bulleted",
  grains: "database",
  pillars: "id_card",
  "extra-data": "grid_view",
  terminal: "terminal",
  "file-manager": "folder_open",
  services: "instant_mix",
  processes: "chart_data",
  "user-sessions": "group",
  network: "lan",
  "remote-desktop": "desktop_windows",
};

interface MinionNavigationProps {
  tabs: NonNullable<TabsProps["items"]>;
  activeKey: string;
  onChange: (key: string) => void;
}

export function MinionNavigation({ tabs, activeKey, onChange }: MinionNavigationProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const toggleLabel = t(expanded ? "minions.drawer.hide-labels" : "minions.drawer.show-labels");

  const items = groupMinionDetailsTabs(tabs).flatMap((group, groupIndex) =>
    group.map((tab, index) => ({
      ...tab,
      label: (
        <>
          {groupIndex > 0 && index === 0 && <span className={styles.groupDivider} aria-hidden />}
          <span className={styles.navIcon} aria-hidden>
            <MatIcon icon={tabIcons[tab.key] ?? "grid_view"} size="small" />
          </span>
          <span className={styles.navLabel}>{tab.label}</span>
        </>
      ),
    }))
  );

  return (
    <Tabs
      className={clsx(styles.minionsTabs, expanded && styles.expanded)}
      tabPosition="left"
      activeKey={activeKey}
      onChange={onChange}
      tabBarGutter={4}
      tabBarExtraContent={{
        right: (
          <Tooltip title={expanded ? null : toggleLabel} placement="right">
            <Button
              type="text"
              block
              aria-label={toggleLabel}
              aria-expanded={expanded}
              icon={expanded ? <MenuFoldOutlined /> : <MenuUnfoldOutlined />}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded && toggleLabel}
            </Button>
          </Tooltip>
        ),
      }}
      items={items}
      renderTabBar={(props, TabBar) => (
        <TabBar {...props}>
          {(node) => (
            <Tooltip
              key={node.key}
              placement="right"
              trigger={["hover", "focus"]}
              title={
                expanded
                  ? t(`minions.tab-descriptions.${node.key}`, { defaultValue: "" })
                  : tabs.find((tab) => tab.key === node.key)?.label
              }
            >
              {node}
            </Tooltip>
          )}
        </TabBar>
      )}
    />
  );
}
