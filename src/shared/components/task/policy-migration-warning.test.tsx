import { render, screen } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";

import en from "saltbox-core/locales/en/base.json";
import ru from "saltbox-core/locales/ru/base.json";
import { getPolicyMigration } from "saltbox-core/shared/execution";

import { PolicyMigrationWarning } from "./policy-migration-warning";

async function renderWarning(lng: string) {
  const i18n = createInstance();
  await i18n.init({
    lng,
    defaultNS: "base",
    resources: { ru: { base: ru }, en: { base: en } },
  });
  const migration = getPolicyMigration({
    reason: "incompatible_dependencies",
    conflict_type: "only_failed",
    requirements: [
      { task_id: "a", result_type: "only_failed" },
      { task_id: "b", result_type: "future" },
      { task_id: "c" },
    ],
  });
  render(
    <I18nextProvider i18n={i18n}>
      <PolicyMigrationWarning migration={migration} />
    </I18nextProvider>
  );
}

it.each([
  [
    "ru",
    "Запуск и повтор ошибок заблокированы до подтверждения зависимостей",
    'Условие "только при ошибке" больше не поддерживается',
    "Прежние зависимости: a (Только при ошибке родителя), b (future), c",
  ],
  [
    "en",
    "Run and retry are blocked until the dependencies are confirmed",
    "The failure-only condition is no longer supported",
    "Previous dependencies: a (Only after parent fails), b (future), c",
  ],
])("explains the %s conflict line by line", async (lng, blocked, conflict, requirements) => {
  await renderWarning(lng);
  expect(screen.getByText(blocked)).toBeInTheDocument();
  expect(screen.getByText(conflict)).toBeInTheDocument();
  expect(screen.getByText(requirements)).toBeInTheDocument();
});
