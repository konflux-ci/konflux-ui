import * as React from 'react';
import { useParams } from 'react-router-dom';
import { PipelineRunLabel, PipelineRunType } from '~/consts/pipelinerun';
import { usePipelineRunsForCommitV2 } from '~/hooks/usePipelineRunsForCommitV2';
import { PIPELINE_RUNS_DETAILS_PATH } from '~/routes/paths';
import { RouterParams } from '~/routes/utils';
import { useNamespace } from '~/shared/providers/Namespace';
import { getPipelineRunMetadata } from '~/utils/pipelinerun-metadata';
import { IntegrationTestsRunList, IntegrationTestsRunListError } from './IntegrationTestsRunList';

export interface CommitIntegrationTestsListProps {
  componentName?: string;
  integrationTestScenario: string;
}

/** Test-run history for an application-scoped commit details sidepanel. */
export const CommitIntegrationTestsList: React.FC<CommitIntegrationTestsListProps> = ({
  componentName,
  integrationTestScenario,
}) => {
  const { applicationName, commitName } = useParams<RouterParams>();
  const namespace = useNamespace();

  const [pipelineRuns, loaded, error] = usePipelineRunsForCommitV2(
    namespace,
    applicationName,
    commitName,
    undefined,
    false,
    PipelineRunType.TEST,
  );

  const pipelineRunsToShow = React.useMemo(() => {
    const runs = pipelineRuns ?? [];
    if (!integrationTestScenario) {
      return [];
    }
    return runs.filter((plr) => {
      const scenario = getPipelineRunMetadata(plr, 'scenario');
      const matchesScenario = scenario === integrationTestScenario;
      const matchesComponent = componentName
        ? plr.metadata?.labels?.[PipelineRunLabel.COMPONENT] === componentName
        : true;
      return matchesScenario && matchesComponent;
    });
  }, [pipelineRuns, componentName, integrationTestScenario]);

  if (error) {
    return <IntegrationTestsRunListError />;
  }

  if (!integrationTestScenario || !loaded || !applicationName || !commitName) {
    return null;
  }

  return (
    <IntegrationTestsRunList
      pipelineRuns={pipelineRunsToShow}
      getRunPath={(plr) =>
        PIPELINE_RUNS_DETAILS_PATH.createPath({
          workspaceName: namespace,
          applicationName,
          pipelineRunName: plr.metadata?.name ?? '',
        })
      }
    />
  );
};
