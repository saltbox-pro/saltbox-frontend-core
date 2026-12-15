import { MinusCircleOutlined } from "@ant-design/icons";
import type { JobReturnModel } from "@saltbox/saltbox-core-api-client";
import { Collapse, Steps, type StepsProps, Typography } from "antd";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { getShortJobReturnOutput } from "../utils/job-return-utils";
import {
  getSaltStepComment,
  getSaltStepError,
  getSaltStepStatus,
  getSaltStepTitle,
  matchSaltSkipReason,
  parseSaltStates,
  type SaltStateResult,
} from "../utils/salt-step-status";
import { getJobTracebackSummary } from "../utils/salt-traceback";

import { JobReturnJsonBlock } from "./job-return-json-block";
import { JobReturnOutput } from "./job-return-output";
import styles from "./job-return-steps.module.css";

export interface JobReturnStepsProps {
  jobReturn?: JobReturnModel | null;
  inProcess?: boolean;
}

function StepHumanText({ state }: { state: SaltStateResult }) {
  const { t } = useTranslation();
  const status = getSaltStepStatus(state);

  if (status === "error") {
    const { text, retcode, isTraceback } = getSaltStepError(state);
    if (!text && typeof retcode !== "number") {
      return null;
    }

    return (
      <div>
        {text && <pre className={isTraceback ? styles.traceback : styles.errorText}>{text}</pre>}
        {typeof retcode === "number" && (
          <Typography.Text type="secondary" className={styles.retcode}>
            {t("job-return.step.return-code", { code: retcode })}
          </Typography.Text>
        )}
      </div>
    );
  }

  if (status === "skipped") {
    const reason = matchSaltSkipReason(state) ?? "generic";
    return (
      <Typography.Text type="secondary" className={styles.skipText}>
        {t(`job-return.step.skip-${reason}`)}
      </Typography.Text>
    );
  }

  const comment = getSaltStepComment(state);
  if (!comment) return null;

  return (
    <Typography.Text type="secondary" className={styles.defaultText}>
      {comment}
    </Typography.Text>
  );
}

function StepDescription({ children, output }: { children: ReactNode; output: ReactNode }) {
  const { t } = useTranslation();

  return (
    <div className={styles.description}>
      {children}

      <Collapse
        ghost
        size="small"
        className={styles.technicalCollapse}
        items={[
          {
            key: "technical",
            label: t("job-return.step.technical-output"),
            children: output,
          },
        ]}
      />
    </div>
  );
}

const STEP_ANTD_STATUS: Record<
  ReturnType<typeof getSaltStepStatus>,
  StepsProps["status"] | undefined
> = {
  success: "finish",
  error: "error",
  skipped: undefined,
};

export function JobReturnSteps({ jobReturn, inProcess }: JobReturnStepsProps) {
  const { t } = useTranslation();
  const data = getShortJobReturnOutput(jobReturn);
  const states = inProcess ? null : parseSaltStates(data);

  if (!states) {
    const output = <JobReturnOutput jobReturn={jobReturn} inProcess={inProcess} />;
    const failed = jobReturn?.status === "failed" || jobReturn?.success === false;
    const summary =
      !inProcess && failed && jobReturn?.status !== "waiting" ? getJobTracebackSummary(data) : null;
    if (!summary) return output;

    return (
      <Steps
        direction="vertical"
        size="small"
        className={styles.steps}
        items={[
          {
            status: "error",
            title: t("job-return.step.execution-error"),
            description: (
              <StepDescription output={output}>
                <pre className={styles.traceback}>{summary}</pre>
              </StepDescription>
            ),
          },
        ]}
      />
    );
  }

  const items: StepsProps["items"] = states.map((state, index) => {
    const stepStatus = getSaltStepStatus(state);
    const isSkipped = stepStatus === "skipped";

    return {
      key: `${state.__run_num__ ?? index}-${getSaltStepTitle(state) || index}`,
      status: STEP_ANTD_STATUS[stepStatus],
      icon: isSkipped ? <MinusCircleOutlined className={styles.skippedIcon} /> : undefined,
      title: (
        <span className={isSkipped ? styles.skippedTitle : undefined}>
          {getSaltStepTitle(state)}
        </span>
      ),
      description: (
        <StepDescription output={<JobReturnJsonBlock src={state} initialCollapsed={false} />}>
          <StepHumanText state={state} />
        </StepDescription>
      ),
    };
  });

  return <Steps direction="vertical" size="small" items={items} className={styles.steps} />;
}
