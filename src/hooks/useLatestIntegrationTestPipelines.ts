import * as React from 'react';
import { PipelineRunLabel, PipelineRunType } from '../consts/pipelinerun';
import { PipelineRunKind } from '../types';
import {
  buildPipelineRunListQueryPlan,
  MetadataStyle,
  PipelineRunQuery,
} from '../utils/pipelinerun-metadata';
import { useComponents } from './useComponents';
import { usePipelineRunsV2 } from './usePipelineRunsV2';

export const useLatestIntegrationTestPipelines = (
  namespace: string,
  applicationName: string,
  integrationTestNames: string[],
  style: MetadataStyle = 'legacy',
): [PipelineRunKind[], boolean, unknown] => {
  const [foundNames, setFoundNames] = React.useState<string[]>([]);
  const [latestTestPipelines, setLatestTestPipelines] = React.useState<PipelineRunKind[]>([]);

  const [components, componentsLoaded, componentsError] = useComponents(namespace, applicationName);

  const componentNames = React.useMemo(
    () => (componentsLoaded ? components.map((c) => c.metadata?.name) : []),
    [components, componentsLoaded],
  );

  React.useEffect(() => {
    setFoundNames([]);
  }, [integrationTestNames]);

  const neededNames = React.useMemo(
    () => (integrationTestNames ? integrationTestNames.filter((n) => !foundNames.includes(n)) : []),
    [integrationTestNames, foundNames],
  );

  const query = React.useMemo<PipelineRunQuery>(
    () => ({
      style,
      filters: [{ field: 'pipelineType', operator: 'equals', value: PipelineRunType.TEST }],
    }),
    [style],
  );

  const [pipelineRuns, pipelineRunsLoaded, plrError, getNextPage] = usePipelineRunsV2(
    !componentsLoaded || !neededNames.length ? null : namespace,
    React.useMemo(() => {
      const plan = buildPipelineRunListQueryPlan(query, {
        matchLabels: { [PipelineRunLabel.APPLICATION]: applicationName },
        matchExpressions: [
          {
            key: PipelineRunLabel.TEST_SERVICE_SCENARIO,
            operator: 'In',
            values: neededNames,
          },
        ],
      });
      return { selector: plan.selector, filter: plan.tektonResultsFilter };
    }, [query, applicationName, neededNames]),
  );

  React.useEffect(() => {
    let canceled = false;

    if (plrError || !pipelineRunsLoaded || componentsError || !componentNames || !pipelineRuns) {
      return;
    }

    const testRuns = neededNames.reduce((acc, integrationTestName) => {
      const testRun = pipelineRuns.find(
        (pipeline) =>
          pipeline.metadata?.labels?.[PipelineRunLabel.TEST_SERVICE_SCENARIO] ===
          integrationTestName,
      );
      if (testRun) {
        acc.push(testRun);
      }
      return acc;
    }, []);

    const newNames = testRuns.map(
      (testRun) => testRun.metadata.labels[PipelineRunLabel.TEST_SERVICE_SCENARIO],
    );

    if (!newNames.length) {
      if (neededNames.length) {
        getNextPage?.();
      }
    } else {
      if (!canceled) {
        setFoundNames((prev) => [...prev, ...newNames]);
        setLatestTestPipelines((prev) => [...prev, ...testRuns]);
      }
    }

    return () => {
      canceled = true;
    };
  }, [
    componentNames,
    getNextPage,
    integrationTestNames,
    neededNames,
    pipelineRuns,
    pipelineRunsLoaded,
    plrError,
    componentsError,
  ]);

  return [
    latestTestPipelines,
    componentsLoaded && (neededNames.length === 0 || (pipelineRunsLoaded && !getNextPage)),
    plrError,
  ];
};
