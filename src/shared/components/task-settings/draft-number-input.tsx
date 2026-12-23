import { InputNumber, type InputNumberProps } from "antd";

type Props = Omit<InputNumberProps<string>, "value" | "parser"> & {
  value?: string | number;
  parser: (text: string) => string;
};

export function DraftNumberInput({ value, onChange, parser, ...props }: Props) {
  const text = String(value ?? "");
  const number = parser(text);
  const canStep = !text || number !== "";
  return (
    <InputNumber<string>
      {...props}
      stringMode
      inputMode="decimal"
      value={number}
      parser={parser}
      formatter={() => text}
      onInput={onChange}
      onStep={onChange}
      controls={canStep}
      keyboard={canStep}
    />
  );
}
