import { useParams } from "react-router";

import { JobDetails } from "saltbox-core/features/job-details";

export default function JobPage() {
  const { jobId } = useParams();
  return <JobDetails jobId={jobId} />;
}
