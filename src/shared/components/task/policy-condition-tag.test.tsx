import { PolicyConditionFromJSON } from "@saltbox/saltbox-core-api-client";
import { render, screen } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";

import en from "saltbox-core/locales/en/base.json";
import ru from "saltbox-core/locales/ru/base.json";

import { PolicyConditionTag } from "./policy-condition-tag";

async function renderTag(condition: string | null, lng = "ru") {
  const i18n = createInstance();
  await i18n.init({
    lng,
    defaultNS: "base",
    resources: { ru: { base: ru }, en: { base: en } },
  });
  render(
    <I18nextProvider i18n={i18n}>
      <PolicyConditionTag condition={PolicyConditionFromJSON(condition)} />
    </I18nextProvider>
  );
}

describe("PolicyConditionTag", () => {
  it.each([
    ["future_condition", "ru", "Неизвестное условие"],
    ["only_failed", "en", "Unknown condition"],
  ])("warns about the unsupported condition %s in %s", async (condition, lng, label) => {
    await renderTag(condition, lng);
    expect(screen.getByLabelText(label)).toHaveAttribute("title", label);
    expect(screen.getByRole("img", { name: "warning" })).toBeVisible();
  });

  it.each([
    ["any", "После любого завершения родителя"],
    ["only_success", "Только при успехе родителя"],
  ])("shows the label for %s", async (condition, label) => {
    await renderTag(condition);
    expect(screen.getByLabelText(label)).toHaveAttribute("title", label);
  });

  it("omits the tag for a root policy", async () => {
    await renderTag(null);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});
