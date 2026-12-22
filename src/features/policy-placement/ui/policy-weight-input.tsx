import { InputNumber, type InputNumberProps } from "antd";

import { weightForInput } from "../helpers/placement";

import styles from "./policy-weight-input.module.css";

export function PolicyWeightInput({ value, onChange, ...props }: InputNumberProps<string>) {
  const text = value ?? "";
  const weight = weightForInput(text);
  const canStep = !text || weight !== "";

  // Форме нужен исходный текст. Стандартный парсер InputNumber превращает «1,5» в «15».
  return (
    <InputNumber<string>
      {...props}
      className={styles.weight}
      stringMode
      inputMode="decimal"
      value={weight}
      parser={weightForInput}
      formatter={() => text}
      onInput={onChange}
      onStep={onChange}
      controls={canStep}
      keyboard={canStep}
    />
  );
}
