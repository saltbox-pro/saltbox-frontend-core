import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  BlockOutlined,
  BorderOuterOutlined,
  CloudServerOutlined,
  DatabaseOutlined,
  DesktopOutlined,
  DockerOutlined,
  FolderOutlined,
  FundProjectionScreenOutlined,
  GatewayOutlined,
  HddOutlined,
  LinuxOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  WindowsOutlined,
} from "@ant-design/icons";
import {
  type MinionDetailSchema,
  PolicyMinionStatusCode,
} from "@saltbox/saltbox-core-api-client-next";
import { ErrorZone, RelativeTime } from "@saltbox/saltbox-frontend-common";
import { Badge, Button, Collapse, type CollapseProps, Flex, Skeleton, Tag, Typography } from "antd";
import { observer } from "mobx-react-lite";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { MasterLink } from "saltbox-core/features/masters";
import {
  getPolicyTemplateLabel,
  type MinionPoliciesStore,
} from "saltbox-core/features/minion-policies";
import { MinionTaskStatus } from "saltbox-core/shared/components/minion-task-status";
import {
  getMinionActivityStatus,
  isMinionNeverActive,
} from "saltbox-core/shared/helpers/minion-activity";

import {
  formatMemory,
  getHardwareSummary,
  getMachineEnvironment,
} from "../../helpers/minion-hardware";
import { getPolicyWindow, type PolicyWindowItem } from "../../helpers/policy-window";
import { useOnMinionDataRefreshed } from "../../hooks/use-on-minion-data-refreshed";

import styles from "./minion-overview.module.css";
import { MinionPresence } from "./minion-presence";

interface MinionOverviewProps {
  collectionSlug: string;
  minion: MinionDetailSchema;
  policiesStore: MinionPoliciesStore;
  onOpenPolicies?: () => void;
  detailGroups: CollapseProps["items"];
}

const policyRefreshMs = 10_000;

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
        <button type="button" onClick={() => onOpen(policy.id)}>
          {getPolicyTemplateLabel(policy, i18n.language) || policy.obj_id}
        </button>
        <div className={styles.source}>
          <FolderOutlined /> {collection.title}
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
  const hasWork = !!current || upcoming.length > 0;
  const allFinished = previous.every(
    ({ policy }) =>
      policy.status === PolicyMinionStatusCode.Success ||
      policy.status === PolicyMinionStatusCode.Failed
  );
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) store.refreshLoadedPolicies();
    };
    const interval = window.setInterval(refresh, hasWork ? policyRefreshMs : 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [store, hasWork]);

  return (
    <section className={styles.panel}>
      <div className={styles.heading}>
        <SafetyCertificateOutlined />
        <h3>{t("minions.tab-policies")}</h3>
        {(store.policiesLoad.status === "success" || store.policiesTotal > 0) && (
          <Tag>{store.policiesTotal}</Tag>
        )}
        <Button type="link" size="small" onClick={onOpenPolicies}>
          {t("minions.drawer.all-policies")} <ArrowRightOutlined />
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
            {previous.length > 0 && (
              <div>
                <div className={styles.previewLabel}>
                  {t(allFinished ? "minions.drawer.completed" : "minions.drawer.previous")}
                </div>
                <ol className={styles.policies}>
                  {previous.map((item) => (
                    <PolicyRow
                      onOpen={store.openPolicy}
                      key={item.policy.id}
                      item={item}
                      phase="previous"
                    />
                  ))}
                </ol>
              </div>
            )}
            {current && (
              <ol className={styles.policies} aria-label={t("minions.drawer.current")}>
                <PolicyRow onOpen={store.openPolicy} item={current} phase="current" />
              </ol>
            )}
            {upcoming.length > 0 && (
              <div>
                <div className={styles.previewLabel}>{t("minions.drawer.upcoming")}</div>
                <ol className={styles.policies}>
                  {upcoming.map((item) => (
                    <PolicyRow
                      onOpen={store.openPolicy}
                      key={item.policy.id}
                      item={item}
                      phase="upcoming"
                    />
                  ))}
                </ol>
              </div>
            )}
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
      icon: DesktopOutlined,
      label: model ? t("minions.drawer.model") : t("minions.serial-number"),
      value: model || (serial && <Typography.Text copyable>{serial}</Typography.Text>),
      extra: model && serial && (
        <span className={styles.serial}>
          {t("minions.serial-number")} <Typography.Text copyable>{serial}</Typography.Text>
        </span>
      ),
    },
    {
      icon: BorderOuterOutlined,
      label: t("minions.drawer.cpu"),
      value: cpu || processors,
      extra: cpu && processors,
    },
    {
      icon: DatabaseOutlined,
      label: t("minions.drawer.memory"),
      value: memory && `${memory.value} ${t(`minions.drawer.${memory.unit}`)}`,
      extra:
        swap &&
        t("minions.drawer.swap", { size: swap.value, unit: t(`minions.drawer.${swap.unit}`) }),
    },
    {
      icon: FundProjectionScreenOutlined,
      label: t("minions.drawer.graphics"),
      value: graphics[0],
      count: graphics.length,
    },
    {
      icon: HddOutlined,
      label: t("minions.drawer.drives"),
      value: drives[0],
      count: drives.length,
    },
    {
      icon: SettingOutlined,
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
        <CloudServerOutlined />
        <h3>{t("minions.drawer.config")}</h3>
        <Button type="link" size="small" onClick={onOpenDetails}>
          {t("minions.drawer.specs")} <ArrowRightOutlined />
        </Button>
      </div>
      <div className={styles.hardware}>
        {rows.length === 0 && (
          <Typography.Text type="secondary">{t("minions.drawer.empty-config")}</Typography.Text>
        )}
        {rows.map(({ icon: Icon, label, value, extra, count }) => (
          <div key={label} className={styles.hardwareRow}>
            <Icon className={styles.hardwareIcon} />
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

export function MinionOverview({
  collectionSlug,
  minion,
  policiesStore,
  onOpenPolicies,
  detailGroups,
}: MinionOverviewProps) {
  const { t } = useTranslation();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const details = <Collapse items={detailGroups} defaultActiveKey={["general"]} />;
  const { id, master, grains } = minion;
  const neverActive = isMinionNeverActive(minion);
  const status = getMinionActivityStatus(minion);
  const ip = Object.values(grains.ip4_interfaces ?? {})
    .flat()
    .find((address) => typeof address === "string" && !address.startsWith("127."));
  const os = [grains.osfullname, grains.osrelease].filter(Boolean).join(" ");
  const host = grains.fqdn || grains.host;
  const arch = grains.osarch || grains.cpuarch;
  const environment = getMachineEnvironment(grains.virtual);
  const MachineIcon =
    grains.kernel === "Linux"
      ? LinuxOutlined
      : grains.kernel === "Windows"
        ? WindowsOutlined
        : DesktopOutlined;

  useEffect(() => {
    policiesStore.ensureLoaded(id);
  }, [id, policiesStore]);

  useOnMinionDataRefreshed(minion.minion_id, () => policiesStore.reloadIfLoaded(id));

  if (neverActive) {
    return (
      <Flex className={styles.dashboard} vertical gap="middle">
        <PolicyOverview policiesStore={policiesStore} onOpenPolicies={onOpenPolicies} />
        {details}
      </Flex>
    );
  }

  return (
    <div className={styles.dashboard}>
      <section className={styles.machine}>
        <Flex align="center" gap="middle" wrap>
          <div className={styles.deviceIcon}>
            <MachineIcon />
          </div>
          <div className={styles.identity}>
            <Flex align="center" gap="small" wrap>
              <h2>{os || t("minions.tab-labels.dashboard")}</h2>
              {arch && <Tag>{arch}</Tag>}
            </Flex>
            <Flex align="center" gap="small" wrap>
              {host && (
                <Typography.Text type="secondary" copyable>
                  {host}
                </Typography.Text>
              )}
              {environment && (
                <span className={styles.environment}>
                  {environment.kind === "physical" && <DesktopOutlined />}
                  {environment.kind === "container" && <BlockOutlined />}
                  {environment.kind === "docker" && <DockerOutlined />}
                  {environment.kind === "platform" && <GatewayOutlined />}
                  {environment.name ?? t(`minions.drawer.${environment.kind}`)}
                </span>
              )}
            </Flex>
          </div>
          <div className={styles.activity}>
            <Badge
              status={
                minion.presence_status === "unknown"
                  ? "default"
                  : status === "active"
                    ? "success"
                    : "error"
              }
              text={
                <strong>
                  {minion.presence_status === "unknown"
                    ? t("minions.drawer.presence.unknown")
                    : t(`minions.activity-status.${status}`)}
                </strong>
              }
            />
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
            <dd>{ip ? <Typography.Text copyable>{ip}</Typography.Text> : "—"}</dd>
          </div>
          <div>
            <dt>{t("minions.salt-master")}</dt>
            <dd>{master ? <MasterLink masterId={master} /> : "—"}</dd>
          </div>
          <div>
            <dt>{t("minions.salt-version")}</dt>
            <dd>{grains.saltversion || "—"}</dd>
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
          <Button icon={<ArrowLeftOutlined />} onClick={() => setDetailsOpen(false)}>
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
}
