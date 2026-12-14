import type { ConfigurationParameter } from "@saltbox/saltbox-core-api-client-next";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";

import type { Value } from "../helpers/editor";

import { ConfigurationInput } from "./configuration-input";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const interval: ConfigurationParameter = {
  section: "salt",
  name: "loop_interval",
  kind: "integer",
  values: { saved: 75, running: 75 },
  nullable: false,
  minimum: 1,
  maximum: 2147483647,
  options: [],
  pending: false,
};

function IntervalEditor() {
  const [value, setValue] = useState<Value>(75);
  return <ConfigurationInput row={interval} value={value} onChange={setValue} />;
}

it("invalidates the previous draft when a smaller out-of-range value is entered", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<IntervalEditor />));
    const input = container.querySelector("input");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (!input || !setter) throw new Error("Missing interval input");
    const enter = (value: string) =>
      act(async () => {
        setter.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });

    await enter("120");
    expect(container.querySelector('[role="alert"]')).toBeNull();
    for (const value of ["0.5", "0", "2.5", "2147483648"]) {
      await enter(value);
      expect(container.querySelector('[role="alert"]')?.textContent).toBe("invalidInterval");
    }
    await enter("2147483647");
    expect(container.querySelector('[role="alert"]')).toBeNull();
    await enter("1");
    expect(container.querySelector('[role="alert"]')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});
