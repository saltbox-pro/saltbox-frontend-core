import type { MasterViewSchema } from "@saltbox/saltbox-core-api-client";
import { EMPTY_VALUE, PageHeader } from "@saltbox/saltbox-frontend-common";
import { Typography } from "antd";
import { observer } from "mobx-react-lite";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { apiCoreStore } from "saltbox-core/store";

export const MasterPageHeader = observer(function MasterPageHeader({
  masterId,
}: {
  masterId?: string;
}) {
  const { t } = useTranslation();
  const [master, setMaster] = useState<MasterViewSchema>();
  const mastersApi = apiCoreStore.mastersApi;

  useEffect(() => {
    if (!masterId || !mastersApi) return;

    const request = new AbortController();
    mastersApi
      .mastersList(
        { MasterListBody: { query: { master_id: masterId }, limit: 1 } },
        { signal: request.signal }
      )
      .then(({ data }) => {
        if (!request.signal.aborted) setMaster(data[0]);
      })
      .catch(() => undefined);

    return () => request.abort();
  }, [masterId, mastersApi]);

  const title = master?.master_id === masterId ? master?.title : undefined;

  return (
    <PageHeader
      title={title || masterId || EMPTY_VALUE}
      titleExtra={
        title &&
        title !== masterId && (
          <Typography.Text type="secondary">
            {t("masters.controller-id", { id: masterId })}
          </Typography.Text>
        )
      }
    />
  );
});
