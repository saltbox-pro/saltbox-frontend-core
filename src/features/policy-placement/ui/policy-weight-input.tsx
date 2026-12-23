import type { InputNumberProps } from "antd";

import { DraftNumberInput } from "saltbox-core/shared/components/task-settings/draft-number-input";

import { weightForInput } from "../helpers/placement";

import styles from "./policy-weight-input.module.css";

export function PolicyWeightInput(props: InputNumberProps<string>) {
  return <DraftNumberInput {...props} className={styles.weight} parser={weightForInput} />;
}
