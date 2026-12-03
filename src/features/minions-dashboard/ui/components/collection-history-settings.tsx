import { DeleteOutlined } from "@ant-design/icons";
import { Button, DatePicker, Flex, Select, TimePicker, Typography } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { useTranslation } from "react-i18next";

import {
  HISTORY_INTERVALS,
  HISTORY_MAX_POINTS,
  HISTORY_RECENT_DAYS,
  resolveHistoryQuery,
  type CollectionHistorySettings,
  type HistoryInterval,
  type HistorySettingsError,
} from "../../model/collection-history";

import styles from "./collection-history.module.css";

type CollectionHistorySettingsProps = {
  error: HistorySettingsError | null;
  timezone?: string;
  value: CollectionHistorySettings;
  onChange: (value: CollectionHistorySettings) => void;
};

const withTime = (date: Dayjs, time: Dayjs) =>
  date
    .hour(time.hour())
    .minute(time.minute())
    .second(time.second())
    .millisecond(time.millisecond());

const hours = Array.from({ length: 24 }, (_, hour) => hour);
const minutes = Array.from({ length: 60 }, (_, minute) => minute);

const disableFutureTime = (date: Dayjs) => {
  const now = dayjs();
  if (!date.isSame(now, "day")) {
    return {};
  }
  return {
    disabledHours: () => hours.filter((hour) => hour > now.hour()),
    disabledMinutes: (hour: number) =>
      hour === now.hour() ? minutes.filter((minute) => minute > now.minute()) : [],
  };
};

export const CollectionHistorySettingsEditor = ({
  error,
  timezone = Intl.DateTimeFormat().resolvedOptions().timeZone,
  value,
  onChange,
}: CollectionHistorySettingsProps) => {
  const { t } = useTranslation();
  const recent = value.recentDays !== undefined;
  const query = resolveHistoryQuery(value, timezone, Date.now());
  const from = query.from ? dayjs(query.from) : null;
  const to = recent || value.to ? dayjs(query.to) : null;
  const status = error ? "error" : undefined;
  const setManualPeriod = (start: Dayjs | null, end: Dayjs | null) => {
    onChange({
      interval: value.interval,
      from: start?.toISOString() ?? "",
      to: end?.toISOString(),
    });
  };

  return (
    <div className={styles.settings}>
      <Flex wrap="wrap" gap={8} className={styles.recentPeriods}>
        {HISTORY_RECENT_DAYS.map((days) => (
          <Button
            key={days}
            type={value.recentDays === days ? "primary" : "default"}
            aria-pressed={value.recentDays === days}
            onClick={() => onChange({ interval: value.interval, recentDays: days })}
          >
            {t(`dashboard.history-recent-${days}`)}
          </Button>
        ))}
      </Flex>
      <div className={styles.periodControl}>
        <label htmlFor="collection-history-period">{t("dashboard.history-period")}</label>
        <div
          className={styles.periodRange}
          onInput={(event) => {
            const input = event.target;
            if (!(input instanceof HTMLInputElement) || input.value !== "") {
              return;
            }
            // RangePicker only reports parsed dates through onChange.
            if (input.id === "collection-history-period") {
              setManualPeriod(null, to);
            } else if (input.id === "collection-history-period-end") {
              setManualPeriod(from, null);
            }
          }}
        >
          <DatePicker.RangePicker
            className={styles.periodPicker}
            id={{ start: "collection-history-period", end: "collection-history-period-end" }}
            allowEmpty={[false, true]}
            allowClear={false}
            format="DD.MM.YYYY"
            placeholder={[t("dashboard.history-start-date"), t("dashboard.history-until-now")]}
            value={[from?.startOf("day") ?? null, to?.startOf("day") ?? null]}
            maxDate={dayjs()}
            status={status}
            onCalendarChange={(dates, _, { range }) => {
              if (!from && range === "start" && dates[0]) {
                setManualPeriod(dates[0].startOf("day"), to);
              } else if (!to && range === "end" && dates[1]) {
                setManualPeriod(from, withTime(dates[1], dayjs().startOf("minute")));
              }
            }}
            onChange={(dates) => {
              if (dates?.[0]) {
                const endTime = to ?? dayjs().startOf("minute");
                setManualPeriod(
                  withTime(dates[0], from ?? dates[0].startOf("day")),
                  dates[1] ? withTime(dates[1], endTime) : null
                );
              }
            }}
          />
          <Button
            icon={<DeleteOutlined />}
            aria-label={t("dashboard.history-clear-end")}
            title={t("dashboard.history-clear-end")}
            disabled={!to}
            onClick={() => setManualPeriod(from, null)}
          />
        </div>
        <div className={styles.periodTimes}>
          <div className={styles.periodControl}>
            <label htmlFor="collection-history-start-time">
              {t("dashboard.history-start-time")}
            </label>
            <TimePicker
              id="collection-history-start-time"
              allowClear={false}
              format="HH:mm"
              status={status}
              value={from}
              disabled={!from}
              disabledTime={() => (from ? disableFutureTime(from) : {})}
              onChange={(time) => {
                if (time && from) {
                  setManualPeriod(withTime(from, time).startOf("minute"), to);
                }
              }}
            />
          </div>
          <div className={styles.periodControl}>
            <label htmlFor="collection-history-end-time">{t("dashboard.history-end-time")}</label>
            <TimePicker
              id="collection-history-end-time"
              allowClear={false}
              format="HH:mm"
              status={status}
              value={to}
              disabled={!to}
              disabledTime={() => (to ? disableFutureTime(to) : {})}
              onChange={(time) => {
                if (time && to) {
                  setManualPeriod(from, withTime(to, time).startOf("minute"));
                }
              }}
            />
          </div>
        </div>
        <Typography.Text type="secondary" className={styles.settingsHint}>
          {t("dashboard.history-open-period-hint")}
        </Typography.Text>
      </div>
      <div className={styles.intervalControl}>
        <label htmlFor="collection-history-interval">{t("dashboard.history-interval")}</label>
        <Select<HistoryInterval>
          id="collection-history-interval"
          value={value.interval}
          options={HISTORY_INTERVALS.map((interval) => ({
            value: interval,
            label: t(`dashboard.history-interval-${interval}`),
          }))}
          onChange={(interval) => onChange({ ...value, interval })}
        />
      </div>
      {error && (
        <Typography.Text type="danger" role="alert" className={styles.settingsError}>
          {t(`dashboard.history-${error}`, { limit: HISTORY_MAX_POINTS })}
        </Typography.Text>
      )}
      <Typography.Text type="secondary" className={styles.settingsHint}>
        {t("dashboard.history-settings-hint", { timezone })}
      </Typography.Text>
    </div>
  );
};
