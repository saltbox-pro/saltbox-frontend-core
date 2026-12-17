import { renderToStaticMarkup } from "react-dom/server";

import { initial } from "../test/configuration-fixtures";

import { ConfigurationActions } from "./configuration-actions";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

it("provides edit without rollback even for a response from the previous server", () => {
  const data = { ...initial, can_rollback: true };
  const view = renderToStaticMarkup(
    <ConfigurationActions
      data={data}
      rows={data.parameters}
      masterId="lab"
      busy={false}
      setDialog={jest.fn()}
      setDraft={jest.fn()}
      submit={jest.fn()}
    />
  );
  expect(view).toContain(">actions.edit<");
  expect(view).not.toContain("rollback");
});

it("rejects a draft after external edits without a new history entry", () => {
  const data = { ...initial, edit_token: "new" };
  const view = renderToStaticMarkup(
    <ConfigurationActions
      data={data}
      rows={data.parameters}
      masterId="lab"
      busy={false}
      draft={{ revision: 1, edit_token: "previous", values: {} }}
      setDialog={jest.fn()}
      setDraft={jest.fn()}
      submit={jest.fn()}
    />
  );
  expect(view).toContain("conflict");
});
