import { DatePicker, Select, TimePicker, Typography } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { useTranslation } from "react-i18next";

import {
  HISTORY_INTERVALS,
  HISTORY_MAX_POINTS,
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

export const CollectionHistorySettingsEditor = ({
  error,
  timezone,
  value,
  onChange,
}: CollectionHistorySettingsProps) => {
  const { t } = useTranslation();
  const from = dayjs(value.from);
  const to = dayjs(value.to);
  const status = error ? "error" : undefined;

  return (
    <div className={styles.settings}>
      <div className={styles.periodControl}>
        <label htmlFor="collection-history-period">{t("dashboard.history-period")}</label>
        <DatePicker.RangePicker
          id={{ start: "collection-history-period", end: "collection-history-period-end" }}
          allowClear={false}
          format="DD.MM.YYYY"
          value={[from.startOf("day"), to.startOf("day")]}
          maxDate={dayjs()}
          status={status}
          presets={[7, 30, 90].map((days) => ({
            label: t("dashboard.history-last-days", { count: days }),
            value: () => {
              const today = dayjs().startOf("day");
              return [today.subtract(days, "day"), today];
            },
          }))}
          onChange={(dates) => {
            if (dates?.[0] && dates[1]) {
              onChange({
                ...value,
                from: withTime(dates[0], from).toISOString(),
                to: withTime(dates[1], to).toISOString(),
              });
            }
          }}
        />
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
              onChange={(time) => {
                if (time) {
                  onChange({ ...value, from: withTime(from, time).toISOString() });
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
              onChange={(time) => {
                if (time) {
                  onChange({ ...value, to: withTime(to, time).toISOString() });
                }
              }}
            />
          </div>
        </div>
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
