import { DockerOutlined, LinuxOutlined, WindowsOutlined } from "@ant-design/icons";
import { type MinionDetailSchema, PolicyMinionStatusCode } from "@saltbox/saltbox-core-api-client";
import {
  CopyToClipboardButton,
  EMPTY_VALUE,
  ErrorZone,
  RelativeTime,
} from "@saltbox/saltbox-frontend-common";
import { Alert, Button, Flex, Skeleton, Tag, Typography } from "antd";
import { observer } from "mobx-react-lite";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { MasterLink } from "saltbox-core/features/masters";
import {
  getPolicyMinionId,
  getPolicyTemplateLabel,
  type MinionPoliciesStore,
  MinionPolicyLink,
} from "saltbox-core/features/minion-policies";
import { MinionActivityBadge } from "saltbox-core/shared/components/minion-last-activity";
import { MinionTaskStatus } from "saltbox-core/shared/components/minion-task-status";
import { getMinionActivityStatus } from "saltbox-core/shared/helpers/minion-activity";

import {
  formatMemory,
  getHardwareSummary,
  getMachineEnvironment,
} from "../../helpers/minion-hardware";
import { getPolicyWindow, type PolicyWindowItem } from "../../helpers/policy-window";
import type { OnFilterButtonHandler } from "../../types/minion-details-props";

import { MinionCharacteristics } from "./minion-characteristics";
import styles from "./minion-overview.module.css";
import { MinionPresence } from "./minion-presence";
import { renderOverviewIcon } from "./render-overview-icon";

interface MinionOverviewProps {
  collectionSlug: string;
  minion: MinionDetailSchema;
  policiesStore: MinionPoliciesStore;
  onOpenPolicies: () => void;
  onFilterButton?: OnFilterButtonHandler;
}

function renderCopyableText(text: string, type?: "secondary") {
  return (
    <Typography.Text type={type}>
      {text} <CopyToClipboardButton text={text} />
    </Typography.Text>
  );
}

function PolicyRow({
  item,
  phase,
  onOpen,
}: {
  onOpen: (assignmentId: string) => void;
  item: PolicyWindowItem;
  phase: "previous" | "current" | "upcoming";
}) {
  const { i18n } = useTranslation();
  const { policy, collection } = item;
  const time =
    phase === "current" ? policy.start_last_dt : phase === "previous" ? policy.finished_dt : null;
  return (
    <li aria-current={phase === "current" ? "step" : undefined}>
      <div>
        <MinionPolicyLink assignmentId={policy.id} onOpen={onOpen} className={styles.policyLink}>
          {getPolicyTemplateLabel(policy, i18n.language) || getPolicyMinionId(policy)}
        </MinionPolicyLink>
        <div className={styles.source}>
          {renderOverviewIcon("folder")} {collection.title}
          {time && (
            <>
              <span>·</span>
              <RelativeTime date={time} />
            </>
          )}
        </div>
      </div>
      <MinionTaskStatus status={policy.status} showIcon />
    </li>
  );
}

const PolicyOverview = observer(function PolicyOverview({
  policiesStore: store,
  onOpenPolicies,
}: Pick<MinionOverviewProps, "policiesStore" | "onOpenPolicies">) {
  const { t } = useTranslation();
  const { previous, current, upcoming } = getPolicyWindow(store.groups);
  const allFinished = previous.every(
    ({ policy }) =>
      policy.status === PolicyMinionStatusCode.Success ||
      policy.status === PolicyMinionStatusCode.Failed
  );

  const renderGroup = (items: PolicyWindowItem[], phase: "previous" | "upcoming", label: string) =>
    items.length > 0 && (
      <div>
        <div className={styles.previewLabel}>{label}</div>
        <ol className={styles.policies}>
          {items.map((item) => (
            <PolicyRow key={item.policy.id} item={item} phase={phase} onOpen={store.openPolicy} />
          ))}
        </ol>
      </div>
    );

  return (
    <section className={styles.panel}>
      <div className={styles.heading}>
        {renderOverviewIcon("verified_user")}
        <h3>{t("minions.tab-policies")}</h3>
        {(store.policiesLoad.status === "success" || store.policiesTotal > 0) && (
          <Tag>{store.policiesTotal}</Tag>
        )}
        <Button type="link" size="small" onClick={onOpenPolicies}>
          {t("minions.drawer.all-policies")} {renderOverviewIcon("arrow_forward")}
        </Button>
      </div>
      <ErrorZone level="block" loaders={[store.policiesLoad]}>
        {store.policiesTotal === 0 &&
        (store.policiesLoad.isLoading || store.policiesLoad.status === "idle") ? (
          <Skeleton active title={false} />
        ) : store.policiesTotal === 0 ? (
          <Typography.Text type="secondary">{t("minions.policies.empty")}</Typography.Text>
        ) : (
          <div className={styles.policyWindow}>
            {renderGroup(
              previous,
              "previous",
              t(allFinished ? "minions.drawer.completed" : "minions.drawer.previous")
            )}
            {current && (
              <ol className={styles.policies} aria-label={t("minions.drawer.current")}>
                <PolicyRow onOpen={store.openPolicy} item={current} phase="current" />
              </ol>
            )}
            {renderGroup(upcoming, "upcoming", t("minions.drawer.upcoming"))}
          </div>
        )}
      </ErrorZone>
    </section>
  );
});

function HardwareOverview({
  grains,
  onOpenDetails,
}: {
  grains: MinionDetailSchema["grains"];
  onOpenDetails: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { model, cpu, graphics, drives } = getHardwareSummary(grains);
  const memory = formatMemory(grains.mem_total, i18n.language);
  const swap = formatMemory(grains.swap_total, i18n.language);
  const serial = grains.serialnumber?.trim();
  const bios = [grains.biosvendor, grains.biosversion].filter(Boolean).join(" ");
  const processors = grains.num_cpus ? t("minions.drawer.cores", { count: grains.num_cpus }) : "";
  const rows = [
    {
      icon: renderOverviewIcon("computer"),
      label: model ? t("minions.drawer.model") : t("minions.serial-number"),
      value: model || (serial && renderCopyableText(serial)),
      extra: model && serial && (
        <span className={styles.serial}>
          {t("minions.serial-number")} {renderCopyableText(serial)}
        </span>
      ),
    },
    {
      icon: renderOverviewIcon("memory"),
      label: t("minions.drawer.cpu"),
      value: cpu || processors,
      extra: cpu && processors,
    },
    {
      icon: renderOverviewIcon("memory_alt"),
      label: t("minions.drawer.memory"),
      value: memory && `${memory.value} ${t(`minions.drawer.${memory.unit}`)}`,
      extra:
        swap &&
        t("minions.drawer.swap", { size: swap.value, unit: t(`minions.drawer.${swap.unit}`) }),
    },
    {
      icon: renderOverviewIcon("display_settings"),
      label: t("minions.drawer.graphics"),
      value: graphics[0],
      count: graphics.length,
    },
    {
      icon: renderOverviewIcon("hard_disk"),
      label: t("minions.drawer.drives"),
      value: drives[0],
      count: drives.length,
    },
    {
      icon: renderOverviewIcon("developer_board"),
      label: t("minions.drawer.bios"),
      value: bios,
      extra:
        grains.biosreleasedate &&
        t("minions.drawer.bios-release", { date: grains.biosreleasedate }),
    },
  ].filter(({ value }) => value);

  return (
    <section className={styles.panel}>
      <div className={styles.heading}>
        {renderOverviewIcon("devices")}
        <h3>{t("minions.drawer.config")}</h3>
        <Button type="link" size="small" onClick={onOpenDetails}>
          {t("minions.drawer.specs")} {renderOverviewIcon("arrow_forward")}
        </Button>
      </div>
      <div className={styles.hardware}>
        {rows.length === 0 && (
          <Typography.Text type="secondary">{t("minions.drawer.empty-config")}</Typography.Text>
        )}
        {rows.map(({ icon, label, value, extra, count }) => (
          <div key={label} className={styles.hardwareRow}>
            {icon}
            <span className={styles.hardwareText}>
              <span>{label}</span>
              <strong>
                {value}
                {count && count > 1 ? <Tag className={styles.extraCount}>+{count - 1}</Tag> : null}
              </strong>
              {extra && <span>{extra}</span>}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

export const MinionOverview = observer(function MinionOverview({
  collectionSlug,
  minion,
  policiesStore,
  onOpenPolicies,
  onFilterButton,
}: MinionOverviewProps) {
  const { t } = useTranslation();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const details = (
    <MinionCharacteristics
      minion={minion}
      onFilterButton={onFilterButton}
      onOpenPoliciesTab={onOpenPolicies}
    />
  );
  const { master, grains } = minion;
  const status = getMinionActivityStatus(minion);
  useEffect(() => {
    policiesStore.ensurePoliciesLoaded();
  }, [policiesStore]);

  if (status === "never-active") {
    return (
      <Flex className={styles.dashboard} vertical gap="middle">
        <Alert type="info" showIcon message={t("minions.never-active-alert")} />
        <PolicyOverview policiesStore={policiesStore} onOpenPolicies={onOpenPolicies} />
        {details}
      </Flex>
    );
  }

  const ip = Object.values(grains.ip4_interfaces ?? {})
    .flat()
    .find((address) => typeof address === "string" && !address.startsWith("127."));
  const os = [grains.osfullname, grains.osrelease].filter(Boolean).join(" ");
  const host = grains.fqdn || grains.host;
  const arch = grains.osarch || grains.cpuarch;
  const environment = getMachineEnvironment(grains.virtual);
  const machineIcon =
    grains.kernel === "Linux" ? (
      <LinuxOutlined />
    ) : grains.kernel === "Windows" ? (
      <WindowsOutlined />
    ) : (
      renderOverviewIcon("computer")
    );

  return (
    <div className={styles.dashboard}>
      <section className={styles.machine}>
        <Flex align="center" gap="middle" wrap>
          <div className={styles.deviceIcon}>{machineIcon}</div>
          <div className={styles.identity}>
            <Flex align="center" gap="small" wrap>
              <h2>{os || t("minions.tab-labels.dashboard")}</h2>
              {arch && <Tag>{arch}</Tag>}
            </Flex>
            <Flex align="center" gap="small" wrap>
              {host && renderCopyableText(host, "secondary")}
              {environment && (
                <span className={styles.environment}>
                  {environment.kind === "physical" && renderOverviewIcon("desktop_windows")}
                  {environment.kind === "container" && renderOverviewIcon("deployed_code")}
                  {environment.kind === "docker" && <DockerOutlined />}
                  {environment.kind === "platform" && renderOverviewIcon("layers")}
                  {environment.name ?? t(`minions.drawer.${environment.kind}`)}
                </span>
              )}
            </Flex>
          </div>
          <div className={styles.activity}>
            <MinionActivityBadge status={status} showLabel />
            <div title={t("minions.table-last-activity")}>
              <RelativeTime
                date={minion.last_activity}
                fallback={<>{t("minions.never-synced")}</>}
              />
            </div>
          </div>
        </Flex>
        <dl className={styles.connection}>
          <div>
            <dt>{t("minions.drawer.ip")}</dt>
            <dd>{ip ? renderCopyableText(ip) : EMPTY_VALUE}</dd>
          </div>
          <div>
            <dt>{t("minions.salt-master")}</dt>
            <dd>{master ? <MasterLink masterId={master} /> : EMPTY_VALUE}</dd>
          </div>
          <div>
            <dt>{t("minions.salt-version")}</dt>
            <dd>{grains.saltversion || EMPTY_VALUE}</dd>
          </div>
        </dl>
      </section>
      {collectionSlug && (
        <div hidden={detailsOpen}>
          <MinionPresence minion={minion} collectionSlug={collectionSlug} />
        </div>
      )}
      {detailsOpen ? (
        <Flex vertical align="start" gap="middle">
          <Button icon={renderOverviewIcon("arrow_back")} onClick={() => setDetailsOpen(false)}>
            {t("minions.drawer.back")}
          </Button>
          <div className={styles.details}>{details}</div>
        </Flex>
      ) : (
        <div className={styles.panels}>
          <PolicyOverview policiesStore={policiesStore} onOpenPolicies={onOpenPolicies} />
          <HardwareOverview grains={grains} onOpenDetails={() => setDetailsOpen(true)} />
        </div>
      )}
    </div>
  );
});
