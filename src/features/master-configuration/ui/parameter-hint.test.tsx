import { act } from "react";
import { createRoot } from "react-dom/client";

import { ParameterHint } from "./parameter-hint";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

it.each([undefined, "Minions may disconnect"])(
  "keeps the popover open on click after focus and closes it with Escape, warning %s",
  async (warning) => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const onKeyDown = jest.fn();
    document.body.addEventListener("keydown", onKeyDown);
    try {
      await act(async () =>
        root.render(
          <ParameterHint field="Transport" description="Test description" warning={warning} />
        )
      );
      const button = container.querySelector("button");
      if (!button) throw new Error("Missing help button");
      expect(button.getAttribute("aria-expanded")).toBe("false");
      await act(async () => button.focus());
      expect(button.getAttribute("aria-expanded")).toBe("true");
      await act(async () => button.click());
      expect(button.getAttribute("aria-expanded")).toBe("true");
      expect(document.body.textContent).toContain("Test description");
      expect(document.body.textContent?.includes("critical")).toBe(Boolean(warning));
      if (warning) expect(document.body.textContent).toContain(warning);
      await act(async () => {
        button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      });
      expect(button.getAttribute("aria-expanded")).toBe("false");
      expect(onKeyDown).not.toHaveBeenCalled();
      await act(async () => button.click());
      expect(button.getAttribute("aria-expanded")).toBe("true");
    } finally {
      await act(async () => root.unmount());
      document.body.removeEventListener("keydown", onKeyDown);
      container.remove();
    }
  }
);
