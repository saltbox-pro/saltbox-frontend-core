import { render, screen } from "@testing-library/react";
import { act } from "react";

import { ParameterHint } from "./parameter-hint";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

it.each([undefined, "Minions may disconnect"])(
  "keeps the popover open on click after focus and closes it with Escape, warning %s",
  async (warning) => {
    const onKeyDown = jest.fn();
    document.body.addEventListener("keydown", onKeyDown);
    try {
      render(<ParameterHint field="Transport" description="Test description" warning={warning} />);
      const button = screen.getByRole("button");
      expect(button).toHaveAttribute("aria-expanded", "false");
      await act(async () => button.focus());
      expect(button).toHaveAttribute("aria-expanded", "true");
      await act(async () => button.click());
      expect(button).toHaveAttribute("aria-expanded", "true");
      expect(document.body).toHaveTextContent("Test description");
      expect(document.body.textContent?.includes("critical")).toBe(Boolean(warning));
      if (warning) expect(document.body).toHaveTextContent(warning);
      await act(async () => {
        button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      });
      expect(button).toHaveAttribute("aria-expanded", "false");
      expect(onKeyDown).not.toHaveBeenCalled();
      await act(async () => button.click());
      expect(button).toHaveAttribute("aria-expanded", "true");
    } finally {
      document.body.removeEventListener("keydown", onKeyDown);
    }
  }
);
