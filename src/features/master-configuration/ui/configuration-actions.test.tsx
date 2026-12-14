import type { MasterConfigurationView } from "@saltbox/saltbox-core-api-client";
import { renderToStaticMarkup } from "react-dom/server";

import { ConfigurationActions } from "./configuration-actions";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

it("provides edit without rollback even for a response from the previous server", () => {
  const data = {
    editable: true,
    revision: 1,
    parameters: [],
    can_rollback: true,
  } as unknown as MasterConfigurationView;
  const html = renderToStaticMarkup(
    <ConfigurationActions
      data={data}
      masterId="lab"
      busy={false}
      setDialog={jest.fn()}
      setDraft={jest.fn()}
      submit={jest.fn()}
    />
  );
  expect(html).toContain(">edit<");
  expect(html).not.toContain("rollback");
});

it("rejects a draft after external edits without a new history entry", () => {
  const data = {
    editable: true,
    revision: 1,
    edit_token: "new",
    parameters: [],
  } as unknown as MasterConfigurationView;
  const html = renderToStaticMarkup(
    <ConfigurationActions
      data={data}
      masterId="lab"
      busy={false}
      draft={{ revision: 1, edit_token: "previous", values: {} }}
      setDialog={jest.fn()}
      setDraft={jest.fn()}
      submit={jest.fn()}
    />
  );
  expect(html).toContain("conflict");
});
