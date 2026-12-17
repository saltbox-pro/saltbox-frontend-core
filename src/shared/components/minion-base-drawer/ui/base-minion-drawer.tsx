import { LinkOutlined } from "@ant-design/icons";
import {
  CopyToClipboardButton,
  InfoDrawer,
  type InfoDrawerProps,
} from "@saltbox/saltbox-frontend-common";
import { Flex } from "antd";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import {
  buildMinionDetailsPagePath,
  type MinionDetailsTabKey,
} from "saltbox-core/features/minion-details";
import { DRAWER_IDS, type MinionDrawerId } from "saltbox-core/shared/constants/drawer-ids";

export interface BaseMinionDrawerProps extends Omit<
  InfoDrawerProps,
  "drawerId" | "titleName" | "titleLabel" | "linkTo" | "linkTitle" | "linkComponent"
> {
  drawerId?: MinionDrawerId;
  innerId: string;
  id: string;
  slug: string | null | undefined;
  activeTab?: MinionDetailsTabKey;
}

export function BaseMinionDrawer({
  innerId,
  id,
  slug,
  activeTab,
  children,
  drawerId = DRAWER_IDS.minionDetails,
  width = 820,
  linkPlacement = "extra",
  titleCopyable = true,
  ...restProps
}: BaseMinionDrawerProps) {
  const { t } = useTranslation();
  const path = innerId && slug ? buildMinionDetailsPagePath(slug, innerId, activeTab) : undefined;
  const isDetails = drawerId === DRAWER_IDS.minionDetails;
  const sectionLink = isDetails && path ? new URL(path, window.location.origin).href : undefined;

  return (
    <InfoDrawer
      drawerId={drawerId}
      titleName={id}
      titleLabel={t("minions.minion")}
      linkTo={isDetails ? undefined : path}
      titleCopyable={titleCopyable && !sectionLink}
      titleExtra={
        sectionLink && (
          <Flex gap={4}>
            {titleCopyable && <CopyToClipboardButton text={id} />}
            <CopyToClipboardButton
              text={sectionLink}
              icon={<LinkOutlined />}
              title={t("minions.drawer.copy-link")}
              aria-label={t("minions.drawer.copy-link")}
            />
          </Flex>
        )
      }
      linkTitle={t("minions.open-minion-details-page")}
      linkComponent={Link}
      linkPlacement={linkPlacement}
      width={width}
      {...restProps}
      resizable
    >
      {children}
    </InfoDrawer>
  );
}
