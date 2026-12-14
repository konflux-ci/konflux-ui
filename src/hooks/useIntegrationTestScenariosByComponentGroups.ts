import * as React from 'react';
import { useK8sWatchResource } from '../k8s';
import { IntegrationTestScenarioGroupVersionKind, IntegrationTestScenarioModel } from '../models';
import { IntegrationTestScenarioKind } from '../types/coreBuildService';
import { filterDeletedResources } from '../utils/resource-utils';

/**
 * Integration test scenarios for a union of component groups. `groupNames` is
 * `undefined` while the groups are unresolved (reported as loading) and `[]`
 * when the component belongs to no group (no scenarios). `loaded` is true
 * once the groups are resolved and the initial fetch completed — including
 * when it failed, in which case `scenarios` stays `undefined` and the error
 * is returned in the tuple.
 */
export const useIntegrationTestScenariosByComponentGroups = (
  namespace: string,
  groupNames: string[] | undefined,
): [IntegrationTestScenarioKind[] | undefined, boolean, unknown] => {
  const {
    data: tests,
    isLoading,
    error,
  } = useK8sWatchResource<IntegrationTestScenarioKind[]>(
    {
      groupVersionKind: IntegrationTestScenarioGroupVersionKind,
      namespace,
      isList: true,
    },
    IntegrationTestScenarioModel,
    {
      filterData: filterDeletedResources as (
        resources: IntegrationTestScenarioKind[],
      ) => IntegrationTestScenarioKind[],
    },
  );

  const integrationTests = React.useMemo(() => {
    if (groupNames === undefined || isLoading || error) {
      return undefined;
    }
    return tests?.filter((test) => groupNames.includes(test.spec.componentGroup)) ?? [];
  }, [groupNames, error, isLoading, tests]);

  const loaded = groupNames !== undefined && !isLoading;

  return [integrationTests, loaded, error];
};
