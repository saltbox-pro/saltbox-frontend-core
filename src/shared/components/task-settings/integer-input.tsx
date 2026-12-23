import { InputNumber, type InputNumberProps } from "antd";

import { parseInteger } from "saltbox-core/shared/helpers/parse-integer";

import { DraftNumberInput } from "./draft-number-input";

type Props = Pick<InputNumberProps, "id" | "disabled"> & {
  policy: boolean;
  min: number;
  value?: string | number;
  onChange?: (value: string | number | null) => void;
};

function integerForInput(value: string) {
  return String(parseInteger(value) ?? "");
}

export function IntegerInput({ policy, min, value, ...props }: Props) {
  return policy ? (
    <DraftNumberInput
      {...props}
      min={String(min)}
      value={value}
      parser={integerForInput}
      style={{ width: "100%" }}
    />
  ) : (
    <InputNumber {...props} min={min} value={value} style={{ width: "100%" }} />
  );
}
