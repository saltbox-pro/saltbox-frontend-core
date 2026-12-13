import {
  ApartmentOutlined,
  AppstoreOutlined,
  CodeOutlined,
  ControlOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  DesktopOutlined,
  FolderOpenOutlined,
  FundOutlined,
  IdcardOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SafetyCertificateOutlined,
  TeamOutlined,
  UnorderedListOutlined,
} from "@ant-design/icons";
import { Button, Tabs, Tooltip, type TabsProps } from "antd";
import clsx from "clsx";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import styles from "./minion-details.module.css";

const tabIcons: Record<string, typeof DashboardOutlined> = {
  dashboard: DashboardOutlined,
  policies: SafetyCertificateOutlined,
  "job-returns": UnorderedListOutlined,
  grains: DatabaseOutlined,
  pillars: IdcardOutlined,
  "extra-data": AppstoreOutlined,
  terminal: CodeOutlined,
  "file-manager": FolderOpenOutlined,
  services: ControlOutlined,
  processes: FundOutlined,
  "user-sessions": TeamOutlined,
  network: ApartmentOutlined,
  "remote-desktop": DesktopOutlined,
};

interface MinionDrawerNavigationProps {
  tabs: NonNullable<TabsProps["items"]>;
  activeKey: string;
  onChange: (key: string) => void;
}

export function MinionDrawerNavigation({ tabs, activeKey, onChange }: MinionDrawerNavigationProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const toggleLabel = t(expanded ? "minions.drawer.hide-labels" : "minions.drawer.show-labels");

  return (
    <Tabs
      className={clsx(styles.minionsTabs, styles.drawerTabs, expanded && styles.expanded)}
      tabPosition="left"
      activeKey={activeKey}
      onChange={onChange}
      tabBarGutter={4}
      tabBarExtraContent={{
        left: (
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
      items={tabs.map((tab) => {
        const Icon = tabIcons[tab.key] ?? AppstoreOutlined;
        return {
          ...tab,
          label: (
            <>
              <Icon aria-hidden />
              <span className={styles.navLabel}>{tab.label}</span>
            </>
          ),
        };
      })}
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
