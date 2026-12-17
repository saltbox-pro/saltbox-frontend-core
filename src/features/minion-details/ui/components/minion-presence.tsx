import type { MinionDetailSchema } from "@saltbox/saltbox-core-api-client";
import { EMPTY_VALUE, ErrorZone, formatTimeByUserTZ } from "@saltbox/saltbox-frontend-common";
import { Button, Skeleton, Tooltip } from "antd";
import clsx from "clsx";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { formatDurationDisplay } from "saltbox-core/shared/utils/duration-display";

import { useMinionPresence } from "../../hooks/use-minion-presence";
import {
  formatPresenceRange,
  type PresenceSummary,
  presenceByDay,
  presenceStates,
  presenceSeconds,
  shiftDay,
  startOfWeek,
} from "../../model/presence";

import overview from "./minion-overview.module.css";
import styles from "./minion-presence.module.css";
import { renderOverviewIcon } from "./render-overview-icon";

interface PresenceProps {
  minion: Pick<MinionDetailSchema, "id" | "minion_id">;
  collectionSlug: string;
}

interface ChartProps extends PresenceProps {
  selectedStart?: Date;
  setSelectedStart: (value?: Date) => void;
}

function PresenceChart({ minion, collectionSlug, selectedStart, setSelectedStart }: ChartProps) {
  const { t, i18n } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [selectedDay, setSelectedDay] = useState<number>();
  const { history, loader } = useMinionPresence(
    minion.id,
    minion.minion_id,
    collectionSlug,
    selectedStart
  );
  const current = startOfWeek(new Date());
  const first = selectedStart ?? history?.start ?? current;
  const caption = [
    formatTimeByUserTZ(first, "DD.MM"),
    formatTimeByUserTZ(shiftDay(first, 6), "DD.MM.YYYY"),
  ].join(" – ");
  const handleNext = () => {
    const next = shiftDay(first, 7);
    setSelectedStart(next < current ? next : undefined);
  };

  const rows = useMemo(() => (history ? presenceByDay(history) : []), [history]);
  const weekday = new Intl.DateTimeFormat(i18n.language, { weekday: "short" });
  const { intervals = [], totals } = history ?? {};
  const formatElapsed = (elapsed: number, precision: "day" | "week" | "interval" = "interval") => {
    const seconds = presenceSeconds(elapsed, precision);
    if (precision === "interval" && seconds >= 1 && seconds < 60) {
      return `${seconds.toLocaleString(i18n.language)} ${t("time-units.seconds", { ns: "common" })}`;
    }
    return formatDurationDisplay({ seconds }, t);
  };
  const toggleDay = (index: number) => {
    setExpanded(false);
    setSelectedDay(selectedDay === index ? undefined : index);
  };

  const renderTrack = (items: (typeof rows)[number]["intervals"]) => (
    <div className={styles.dayTrack} aria-hidden>
      {items.map((item) => (
        <Tooltip
          key={item.start.getTime()}
          title={
            <>
              <strong>{t(`minions.drawer.presence.${item.state}`)}</strong>
              <div>{formatPresenceRange(item.start, item.end)}</div>
              {formatElapsed(item.elapsed)}
            </>
          }
        >
          <span
            className={styles[item.state]}
            style={{
              left: `${item.offset}%`,
              width: `${item.width}%`,
            }}
          />
        </Tooltip>
      ))}
    </div>
  );
  const renderIntervals = (items: PresenceSummary["intervals"]) => (
    <ol className={styles.intervals} aria-label={t("minions.drawer.presence.intervals")}>
      {items.map((item) => (
        <li key={item.start.getTime()}>
          <span className={styles.metric}>
            <i className={styles[item.state]} />
            {t(`minions.drawer.presence.${item.state}`)}
          </span>
          <span>{formatPresenceRange(item.start, item.end)}</span>
          <strong>{formatElapsed(item.elapsed)}</strong>
        </li>
      ))}
    </ol>
  );

  const summary =
    totals &&
    presenceStates.map((state) => (
      <span key={state} className={styles.metric}>
        <i className={styles[state]} />
        {t(`minions.drawer.presence.${state}`)}
        <strong>{formatElapsed(totals[state], "week")}</strong>
      </span>
    ));

  return (
    <section className={clsx(overview.panel, styles.presence)}>
      <div className={overview.heading}>
        {renderOverviewIcon("history")}
        <h3>{t("minions.drawer.presence.title")}</h3>
        <div className={styles.navigation}>
          <Button
            type="text"
            size="small"
            icon={renderOverviewIcon("chevron_left")}
            aria-label={t("minions.drawer.presence.week.previous")}
            onClick={() => setSelectedStart(shiftDay(first, -7))}
          />
          <span>{caption}</span>
          <Button
            type="text"
            size="small"
            icon={renderOverviewIcon("chevron_right")}
            disabled={!selectedStart}
            aria-label={t("minions.drawer.presence.week.next")}
            onClick={handleNext}
          />
          {selectedStart && (
            <Button type="link" size="small" onClick={() => setSelectedStart(undefined)}>
              {t("minions.drawer.presence.week.current")}
            </Button>
          )}
        </div>
      </div>
      <ErrorZone level="block" loaders={[loader]}>
        {!history ? (
          <Skeleton active title={false} paragraph={{ rows: 7 }} />
        ) : (
          <>
            <div className={styles.matrix}>
              <div className={styles.row}>
                <span />
                <div className={styles.hours} aria-hidden>
                  {Array.from({ length: 13 }, (_, tick) => (
                    <span key={tick} style={{ left: `${(tick * 100) / 12}%` }}>
                      {String(tick * 2).padStart(2, "0")}
                    </span>
                  ))}
                </div>
                <span>{t("minions.drawer.presence.online")}</span>
              </div>
              {rows.map((day, index) => {
                const label = weekday.format(day.date);
                const date = formatTimeByUserTZ(day.date, "DD.MM");
                const online = day.observed ? formatElapsed(day.online, "day") : EMPTY_VALUE;
                const description = day.observed
                  ? `${t("minions.drawer.presence.daily-online")} ${online}`
                  : t(
                      day.progress
                        ? "minions.drawer.presence.unknown"
                        : "minions.drawer.presence.future"
                    );
                return (
                  <div
                    className={styles.row}
                    key={day.date.getTime()}
                    data-today={day.date.toDateString() === new Date().toDateString()}
                  >
                    <Button
                      type="text"
                      size="small"
                      aria-label={`${label} ${date}, ${description}`}
                      aria-expanded={selectedDay === index}
                      disabled={!day.progress}
                      onClick={() => toggleDay(index)}
                    >
                      <span>{label}</span> {date}
                    </Button>
                    {renderTrack(day.intervals)}
                    <span>{online}</span>
                    {selectedDay === index && renderIntervals(day.intervals)}
                  </div>
                );
              })}
            </div>
            <div className={styles.summary}>
              {summary}
              <Button
                type="link"
                size="small"
                aria-expanded={expanded}
                onClick={() => {
                  setSelectedDay(undefined);
                  setExpanded(!expanded);
                }}
              >
                {t("minions.drawer.presence.intervals")}
                {renderOverviewIcon(expanded ? "keyboard_arrow_up" : "keyboard_arrow_down")}
              </Button>
            </div>
            {expanded && renderIntervals(intervals)}
          </>
        )}
      </ErrorZone>
    </section>
  );
}

export function MinionPresence({ minion, collectionSlug }: PresenceProps) {
  const [selectedStart, setSelectedStart] = useState<Date>();

  return (
    <PresenceChart
      key={`${minion.id}:${collectionSlug}:${selectedStart?.getTime()}`}
      setSelectedStart={setSelectedStart}
      selectedStart={selectedStart}
      minion={minion}
      collectionSlug={collectionSlug}
    />
  );
}
