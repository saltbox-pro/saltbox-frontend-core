import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ParameterHint } from "./parameter-hint";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

it.each([undefined, "Minions may disconnect"])(
  "keeps the popover open on click after focus and closes it with Escape, warning %s",
  async (warning) => {
    const user = userEvent.setup();
    const onKeyDown = jest.fn();
    document.body.addEventListener("keydown", onKeyDown);
    try {
      render(<ParameterHint field="Transport" description="Test description" warning={warning} />);
      const button = screen.getByRole("button", { name: "help" });
      expect(button).toHaveAttribute("aria-expanded", "false");
      await user.tab();
      expect(button).toHaveFocus();
      expect(button).toHaveAttribute("aria-expanded", "true");
      await user.click(button);
      expect(button).toHaveAttribute("aria-expanded", "true");
      await waitFor(() => expect(screen.getByText("Test description")).toBeVisible());
      if (warning) {
        expect(screen.getByText("critical")).toBeVisible();
        expect(screen.getByText(warning)).toBeVisible();
      } else expect(screen.queryByText("critical")).not.toBeInTheDocument();
      onKeyDown.mockClear();
      await user.keyboard("{Escape}");
      expect(button).toHaveAttribute("aria-expanded", "false");
      expect(onKeyDown).not.toHaveBeenCalled();
      await user.click(button);
      expect(button).toHaveAttribute("aria-expanded", "true");
    } finally {
      document.body.removeEventListener("keydown", onKeyDown);
    }
  }
);

it("stays closed after Escape when the pointer entered an already focused hint", async () => {
  jest.useFakeTimers();
  try {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<ParameterHint field="Transport" description="Test description" />);
    const button = screen.getByRole("button", { name: "help" });
    await user.tab();
    await user.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    expect(button).toHaveAttribute("aria-expanded", "false");
    await act(async () => {
      await jest.advanceTimersByTimeAsync(200);
    });
    expect(button).toHaveAttribute("aria-expanded", "false");
  } finally {
    jest.useRealTimers();
  }
});
