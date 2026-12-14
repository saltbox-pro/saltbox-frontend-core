import type { JobReturnModel } from "@saltbox/saltbox-core-api-client";
import { useInfoDrawer } from "@saltbox/saltbox-frontend-common";
import { useParams } from "react-router";

import { JobDetails } from "saltbox-core/features/job-details";
import { DRAWER_IDS } from "saltbox-core/shared/constants/drawer-ids";
import {
  MinionDetailsDrawer,
  type MinionDetailsDrawerOpenParams,
} from "saltbox-core/widgets/minion-details-drawer";

export default function JobPage() {
  const { jobId } = useParams();
  const drawer = useInfoDrawer<MinionDetailsDrawerOpenParams, string, HTMLTableSectionElement>({
    getId: (params) => params.drawerId ?? params.minionId,
    drawerId: DRAWER_IDS.minionDetails,
  });

  const handleRowClick = (row: JobReturnModel) => {
    drawer.toggle({
      masterId: row.salt_master,
      minionId: row.minion_id,
      drawerId: row.id,
    });
  };

  return (
    <>
      <JobDetails
        jobId={jobId}
        minionDrawer={{
          activeRowId: drawer.activeRowId,
          bodyRef: drawer.mainContentRef,
          onRowClick: handleRowClick,
        }}
      />
      <MinionDetailsDrawer drawer={drawer} />
    </>
  );
}
