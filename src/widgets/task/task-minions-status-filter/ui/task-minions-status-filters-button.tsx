import { Statistic } from "antd";

import { ExecutionMinionStatus } from "saltbox-core/shared/execution";

import styles from "./task-minions-status-filter-button.module.css";

export type TaskMinionsStatsCardProps = {
  category: ExecutionMinionStatus | null;
  title: string;
  value: number;
  total: number;
  color: string;
  selectedCategory: ExecutionMinionStatus | null;
  onSelectCategory: (category: ExecutionMinionStatus | null) => void;
};

export const TaskMinionsStatusFiltersButton = ({
  category,
  title,
  value,
  total,
  color,
  selectedCategory,
  onSelectCategory,
}: TaskMinionsStatsCardProps) => {
  const percent = total > 0 ? (!category ? 100 : Math.round((value / total) * 100)) : 0;

  return (
    <div
      className={`${styles.filterButton} ${selectedCategory === category ? styles.filterButtonActive : ""}`}
      onClick={() => onSelectCategory(category)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelectCategory(category);
        }
      }}
    >
      <Statistic
        title={title}
        value={value}
        valueStyle={{ color }}
        suffix={
          !!category && (
            <span className={styles.valuePercent} style={{ color }}>
              {`(${percent}%)`}
            </span>
          )
        }
      />
    </div>
  );
};
