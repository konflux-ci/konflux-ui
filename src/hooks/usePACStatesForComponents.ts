import * as React from 'react';
import { PUSH_BUILD_EVENT_TYPES, PipelineRunLabel, PipelineRunType } from '../consts/pipelinerun';
import { ComponentKind } from '../types';
import {
  BUILD_REQUEST_ANNOTATION,
  BuildRequest,
  ComponentBuildState,
  getConfigurationTime,
  getPACProvision,
  SAMPLE_ANNOTATION,
} from '../utils/component-utils';
import {
  buildPipelineRunListQueryPlan,
  getPipelineRunMetadata,
  MetadataStyle,
  PipelineRunQuery,
} from '../utils/pipelinerun-metadata';
import { useApplicationPipelineGitHubApp } from './useApplicationPipelineGitHubApp';
import { useApplication } from './useApplications';
import { PACState } from './usePACState';
import { usePipelineRunsV2 } from './usePipelineRunsV2';

export type PacStatesForComponents = {
  [componentName: string]: PACState;
};

const getInitialPacStates = (components: ComponentKind[]): PacStatesForComponents =>
  components.reduce((acc, component) => {
    const isSample = component.metadata?.annotations?.[SAMPLE_ANNOTATION] === 'true';
    const pacProvision = getPACProvision(component);
    const isConfigureRequested =
      component.metadata?.annotations?.[BUILD_REQUEST_ANNOTATION] === BuildRequest.configurePac;
    const isMigrationRequested =
      component.metadata?.annotations?.[BUILD_REQUEST_ANNOTATION] === BuildRequest.migratePac;
    const isUnconfigureRequested =
      component.metadata?.annotations?.[BUILD_REQUEST_ANNOTATION] === BuildRequest.unconfigurePac;

    if (isSample) {
      acc[component.metadata.name] = PACState.sample;
      return acc;
    }
    if (isConfigureRequested || isMigrationRequested) {
      acc[component.metadata.name] = PACState.configureRequested;
      return acc;
    }
    if (isUnconfigureRequested) {
      acc[component.metadata.name] = PACState.unconfigureRequested;
      return acc;
    }
    if (pacProvision !== ComponentBuildState.enabled) {
      if (!pacProvision || pacProvision === ComponentBuildState.disabled) {
        acc[component.metadata.name] = PACState.disabled;
      } else {
        acc[component.metadata.name] = PACState.error;
      }
      return acc;
    }
    acc[component.metadata.name] = PACState.loading;
    return acc;
  }, {} as PacStatesForComponents);

const usePACStatesForComponents = (
  components: ComponentKind[],
  style: MetadataStyle = 'legacy',
): PacStatesForComponents => {
  const [componentPacStates, setComponentPacStates] = React.useState<PacStatesForComponents>(
    getInitialPacStates(components),
  );
  const { name: prBotName } = useApplicationPipelineGitHubApp();
  const namespace = components?.[0]?.metadata.namespace;
  const applicationName = components?.[0]?.spec.application;
  const [application, applicationLoaded] = useApplication(namespace, applicationName);

  React.useEffect(() => {
    setComponentPacStates(() => getInitialPacStates(components));
  }, [components]);

  const neededNames = React.useMemo(
    () =>
      components?.length
        ? components
            .filter((component) => componentPacStates[component.metadata.name] === PACState.loading)
            .map((c) => c.metadata.name)
        : [],
    [componentPacStates, components],
  );

  const query = React.useMemo<PipelineRunQuery>(
    () => ({
      style,
      filters: [{ field: 'pipelineType', operator: 'equals', value: PipelineRunType.BUILD }],
    }),
    [style],
  );

  const [pipelineBuildRuns, pipelineBuildRunsLoaded, , getNextPage] = usePipelineRunsV2(
    applicationLoaded ? namespace : null,
    React.useMemo(() => {
      const plan = buildPipelineRunListQueryPlan(query, {
        filterByCreationTimestampAfter: application?.metadata?.creationTimestamp,
        matchLabels: { [PipelineRunLabel.APPLICATION]: applicationName },
        matchExpressions: [
          {
            key: PipelineRunLabel.COMMIT_EVENT_TYPE_LABEL,
            operator: 'In',
            values: PUSH_BUILD_EVENT_TYPES,
          },
        ],
      });
      return { selector: plan.selector, filter: plan.tektonResultsFilter };
    }, [query, application, applicationName]),
  );

  React.useEffect(() => {
    if (pipelineBuildRunsLoaded && pipelineBuildRuns) {
      const updates = {};
      let update = false;
      let allLoaded = true;

      neededNames.forEach((componentName) => {
        const component = components.find((c) => c.metadata.name === componentName);
        const configurationTime: string = getConfigurationTime(component);

        const runsForComponent = pipelineBuildRuns?.filter(
          (p) =>
            getPipelineRunMetadata(p, 'component', style) === componentName &&
            (configurationTime
              ? new Date(p.metadata.creationTimestamp) > new Date(configurationTime)
              : true),
        );
        const prMerged = runsForComponent.find(
          (r) =>
            !r.metadata?.annotations?.[PipelineRunLabel.COMMIT_USER_LABEL]?.includes(prBotName),
        );
        if (prMerged) {
          updates[componentName] = PACState.ready;
          update = true;
        } else if (!getNextPage) {
          updates[componentName] = PACState.pending;
          update = true;
        } else {
          allLoaded = false;
        }
      });

      if (update) {
        setComponentPacStates((prev) => ({ ...prev, ...updates }));
      }

      if (!update && !allLoaded && getNextPage) {
        getNextPage();
      }
    }
  }, [
    components,
    getNextPage,
    neededNames,
    pipelineBuildRuns,
    pipelineBuildRunsLoaded,
    prBotName,
    style,
  ]);

  return componentPacStates;
};

export default usePACStatesForComponents;
