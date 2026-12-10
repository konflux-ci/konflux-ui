import * as React from 'react';
import { useParams } from 'react-router-dom';
import { usePipelineRunsForComponentCommit } from '~/components/CommitsList/CommitDetails/usePipelineRunsForComponentCommit';
import { PipelineRunLabel, PipelineRunType } from '~/consts/pipelinerun';
import { RouterParams } from '~/routes/utils';
import { useNamespace } from '~/shared/providers/Namespace';
import { PipelineRunKind } from '~/types';
import { getPipelineRunDetailsPath } from '~/utils/pipeline-run-routes';
import { getPipelineRunMetadata } from '~/utils/pipelinerun-metadata';
import { IntegrationTestsRunList, IntegrationTestsRunListError } from './IntegrationTestsRunList';

export interface ComponentCommitIntegrationTestsListProps {
  componentName?: string;
  integrationTestScenario: string;
}

/**
 * Test-run history for a component-scoped commit details sidepanel
 * (new Component model). The component route has no applicationName, so
 * retrieval goes through {@link usePipelineRunsForComponentCommit} —
 * which shares cached pages with the commit details view that owns the
 * fetchAllPages fetch — and reads run metadata through the konflux
 * bindings. Run links use the namespace-scoped details path.
 *
 * Rendering is delegated to the shared {@link IntegrationTestsRunList}.
 */
export const ComponentCommitIntegrationTestsList: React.FC<
  ComponentCommitIntegrationTestsListProps
> = ({ componentName, integrationTestScenario }) => {
  const { commitName } = useParams<RouterParams>();
  const namespace = useNamespace();
  const enabled = !!componentName && !!commitName;

  const [pipelineRuns, loaded, error] = usePipelineRunsForComponentCommit(
    enabled && namespace ? namespace : null,
    componentName ?? '',
    commitName ?? '',
  );

  const pipelineRunsToShow = React.useMemo(() => {
    const runs = pipelineRuns ?? [];
    if (!integrationTestScenario || !componentName) {
      return [];
    }
    return runs.filter((plr: PipelineRunKind) => {
      const runType = getPipelineRunMetadata(plr, 'pipelineType', 'konflux');
      const scenario = plr.metadata?.labels?.[PipelineRunLabel.TEST_SERVICE_SCENARIO];
      const matchesComponent =
        getPipelineRunMetadata(plr, 'component', 'konflux') === componentName;
      return (
        runType === PipelineRunType.TEST && scenario === integrationTestScenario && matchesComponent
      );
    });
  }, [pipelineRuns, componentName, integrationTestScenario]);

  if (error) {
    return <IntegrationTestsRunListError />;
  }

  if (!integrationTestScenario || !enabled || !loaded) {
    return null;
  }

  return (
    <IntegrationTestsRunList
      pipelineRuns={pipelineRunsToShow}
      getRunPath={getPipelineRunDetailsPath}
    />
  );
};
