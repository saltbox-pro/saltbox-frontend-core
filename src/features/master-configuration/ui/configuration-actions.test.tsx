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
      begin={jest.fn()}
      cancel={jest.fn()}
      lost={false}
      setDialog={jest.fn()}
      setDraft={jest.fn()}
      submit={jest.fn()}
    />
  );
  expect(view).toContain(">actions.edit<");
  expect(view).not.toContain("rollback");
});
