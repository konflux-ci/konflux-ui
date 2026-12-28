import * as React from 'react';
import { Flex, FlexItem, Label, PageSection, pluralize } from '@patternfly/react-core';
import { SortByDirection } from '@patternfly/react-table';
import { FilterContext } from '~/components/Filter/generic/FilterContext';
import { MENU_DIVIDER } from '~/components/Filter/generic/MultiSelect';
import MonitoredReleasesFilterToolbar from '~/components/Filter/toolbars/MonitoredReleasesFilterToolbar';
import { createFilterObj, FilterType } from '~/components/Filter/utils/filter-utils';
import {
  filterMonitoredReleases,
  MonitoredReleasesFilterState,
} from '~/components/Filter/utils/monitoredreleases-filter-utils';
import PageLayout from '~/components/PageLayout/PageLayout';
import { PipelineRunLabel } from '~/consts/pipelinerun';
import { NAMESPACE_THRESHOLD } from '~/consts/release-monitor';
import { getReleaseStatus } from '~/hooks/useReleaseStatus';
import { useSortedResources } from '~/hooks/useSortedResources';
import { Table } from '~/shared';
import FilteredEmptyState from '~/shared/components/empty-state/FilteredEmptyState';
import { useNamespaceInfo } from '~/shared/providers/Namespace';
import { getErrorState } from '~/shared/utils/error-utils';
import { MonitoredReleaseKind } from '~/types';
import { ReleasePlanKind, ReleasePlanLabel } from '~/types/coreBuildService';
import { ReleasePlanAdmissionKind } from '~/types/release-plan-admission';
import { statuses as statusList } from '~/utils/commits-utils';
import MonitoredReleaseEmptyState from './ReleaseEmptyState';
import { getReleasesListHeader, SortableHeaders } from './ReleaseListHeader';
import ReleaseListRow from './ReleaseListRow';
import ReleasePlanAdmissionsInNamespace from './ReleasePlanAdmissionsInNamespace';
import ReleasePlansInNamespace from './ReleasePlansInNamespace';
import ReleasesInNamespace from './ReleasesInNamespace';
import SelectNamespaceEmptyState from './SelectNamespaceEmptyState';
import { useNamespacesToFetch } from './useNamespacesToFetch';

const sortPaths: Record<SortableHeaders, string> = {
  [SortableHeaders.name]: 'metadata.name',
  [SortableHeaders.completionTime]: 'status.completionTime',
};

const ReleaseMonitorListView: React.FunctionComponent = () => {
  const { filters: unparsedFilters, setFilters, onClearFilters } = React.useContext(FilterContext);

  const parseMonitoredFilters = (filters: FilterType): MonitoredReleasesFilterState => {
    return {
      name: filters?.name || '',
      statuses: filters?.status || [],
      applications: filters?.application || [],
      releasePlans: filters?.releasePlan || [],
      namespaces: filters?.namespace || [],
      components: filters?.component || [],
      products: filters?.product || [],
      productVersions: filters?.productVersion || [],
      showLatest: filters?.showLatest || false,
    } as MonitoredReleasesFilterState;
  };

  const unparseMonitoredFilters = (filters: MonitoredReleasesFilterState): FilterType => {
    return {
      name: filters?.name || '',
      status: filters?.statuses || [],
      application: filters?.applications || [],
      releasePlan: filters?.releasePlans || [],
      namespace: filters?.namespaces || [],
      component: filters?.components || [],
      product: filters?.products || [],
      productVersion: filters?.productVersions || [],
      showLatest: filters?.showLatest || false,
    } as FilterType;
  };

  const filters: MonitoredReleasesFilterState = parseMonitoredFilters(unparsedFilters);

  const handleSetFilters = (newFilters: MonitoredReleasesFilterState) => {
    setFilters(unparseMonitoredFilters(newFilters));
  };

  const [activeSortIndex, setActiveSortIndex] = React.useState<number>(
    SortableHeaders.completionTime,
  );
  const [activeSortDirection, setActiveSortDirection] = React.useState<SortByDirection>(
    SortByDirection.desc,
  );

  const {
    name,
    statuses,
    applications,
    releasePlans,
    namespaces: selectedNamespaces,
    components,
    products,
    productVersions,
  } = filters;

  const { namespaces, namespacesLoaded: loaded, lastUsedNamespace } = useNamespaceInfo();

  const [releases, setReleases] = React.useState<MonitoredReleaseKind[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>();

  const releasesRef = React.useRef<Record<string, MonitoredReleaseKind[]>>({});
  const loadedNamespacesRef = React.useRef<Set<string>>(new Set());

  const releasePlansRef = React.useRef<Record<string, ReleasePlanKind[]>>({});
  const loadedReleasePlansNamespacesRef = React.useRef<Set<string>>(new Set());

  const releasePlanAdmissionsRef = React.useRef<Record<string, ReleasePlanAdmissionKind[]>>({});
  const loadedRPAsNamespacesRef = React.useRef<Set<string>>(new Set());

  // Track target namespaces that need RPA fetching
  const [targetNamespaces, setTargetNamespaces] = React.useState<string[]>([]);
  const targetNamespacesCountRef = React.useRef<number>(0);

  // Manage which namespaces to fetch based on threshold and filters
  const { namespacesToFetch } = useNamespacesToFetch({
    loaded,
    namespaces,
    unparsedFilters,
    lastUsedNamespace,
    setFilters,
    selectedNamespaces,
    threshold: NAMESPACE_THRESHOLD,
  });

  // Function to enrich releases with product data
  const enrichAndSetReleases = React.useCallback(() => {
    const allReleasesLoaded = namespacesToFetch.every((ns) => loadedNamespacesRef.current.has(ns));
    const allReleasePlansLoaded = namespacesToFetch.every((ns) =>
      loadedReleasePlansNamespacesRef.current.has(ns),
    );

    // Calculate expected target namespaces from loaded ReleasePlans only
    const expectedTargetNamespaces = new Set<string>();
    namespacesToFetch.forEach((ns) => {
      const plans = releasePlansRef.current[ns] || [];
      plans.forEach((rp) => {
        if (rp.spec?.target) {
          expectedTargetNamespaces.add(rp.spec.target);
        }
      });
    });

    const allRPAsLoaded =
      expectedTargetNamespaces.size === 0 ||
      Array.from(expectedTargetNamespaces).every((ns) => loadedRPAsNamespacesRef.current.has(ns));

    if (allReleasesLoaded && allReleasePlansLoaded && allRPAsLoaded) {
      const allReleases = Object.values(releasesRef.current).flat();
      const allReleasePlans = Object.values(releasePlansRef.current).flat();
      const allRPAs = Object.values(releasePlanAdmissionsRef.current).flat();

      // Build lookup maps for O(1) access instead of O(n) find operations
      const releasePlansByKey = allReleasePlans.reduce(
        (acc, rp) => {
          const key = `${rp.metadata.namespace}:${rp.metadata.name}`;
          acc[key] = rp;
          return acc;
        },
        {} as Record<string, ReleasePlanKind>,
      );

      const rpasByKey = allRPAs.reduce(
        (acc, rpa) => {
          const key = `${rpa.metadata.namespace}:${rpa.metadata.name}`;
          acc[key] = rpa;
          return acc;
        },
        {} as Record<string, ReleasePlanAdmissionKind>,
      );

      // Enrich releases with product data using O(1) lookups
      const enrichedReleases = allReleases.map((release) => {
        const releasePlanKey = `${release.metadata.namespace}:${release.spec.releasePlan}`;
        const foundReleasePlan = releasePlansByKey[releasePlanKey];

        if (!foundReleasePlan) {
          return { ...release, rpa: '' } as MonitoredReleaseKind;
        }

        const rpaName =
          foundReleasePlan.metadata.labels?.[ReleasePlanLabel.RELEASE_PLAN_ADMISSION] || '';

        if (!rpaName) {
          return { ...release, rpa: '' } as MonitoredReleaseKind;
        }

        const rpaKey = `${foundReleasePlan.spec?.target}:${rpaName}`;
        const rpa = rpasByKey[rpaKey];

        return {
          ...release,
          product: rpa?.spec?.data?.releaseNotes?.product_name || undefined,
          productVersion: rpa?.spec?.data?.releaseNotes?.product_version || undefined,
          rpa: rpaName,
        } as MonitoredReleaseKind;
      });

      setReleases(enrichedReleases);
      setLoading(false);
      setError(null);
    }
  }, [namespacesToFetch]);

  const handleReleasesLoaded = React.useCallback(
    (ns: string, data: MonitoredReleaseKind[]) => {
      releasesRef.current[ns] = data;
      loadedNamespacesRef.current.add(ns);
      // Safe to attempt; enrichAndSetReleases() is internally gated on "all loaded"
      enrichAndSetReleases();
    },
    [enrichAndSetReleases],
  );

  const handleError = React.useCallback((err: unknown) => {
    setError(err);
    setLoading(false);
  }, []);

  const handleReleasePlansLoaded = React.useCallback(
    (ns: string, data: ReleasePlanKind[]) => {
      releasePlansRef.current[ns] = data;
      loadedReleasePlansNamespacesRef.current.add(ns);

      // Determine target namespaces only from LOADED release plans
      const loadedReleasePlans = namespacesToFetch.flatMap(
        (nsName) => releasePlansRef.current[nsName] || [],
      );

      const rpaNamespaces = new Set<string>();
      loadedReleasePlans.forEach((rp) => {
        const target = rp.spec?.target;
        if (target) {
          rpaNamespaces.add(target);
        }
      });

      const targetArray = Array.from(rpaNamespaces);
      setTargetNamespaces(targetArray);
      targetNamespacesCountRef.current = targetArray.length;

      if (targetArray.length === 0) {
        enrichAndSetReleases();
      }
    },
    [namespacesToFetch, enrichAndSetReleases],
  );

  const handleReleasePlanAdmissionsLoaded = React.useCallback(
    (ns: string, data: ReleasePlanAdmissionKind[]) => {
      releasePlanAdmissionsRef.current[ns] = data;
      loadedRPAsNamespacesRef.current.add(ns);
      // Try to enrich if all data is ready
      enrichAndSetReleases();
    },
    [enrichAndSetReleases],
  );

  React.useEffect(() => {
    if (loaded && namespaces.length > 0) {
      setLoading(true);
      releasesRef.current = {};
      loadedNamespacesRef.current = new Set();
      releasePlansRef.current = {};
      loadedReleasePlansNamespacesRef.current = new Set();
      releasePlanAdmissionsRef.current = {};
      loadedRPAsNamespacesRef.current = new Set();
      setTargetNamespaces([]);
      targetNamespacesCountRef.current = 0;
    } else if (loaded) {
      setLoading(false);
    }
  }, [loaded, namespaces]);

  const filterOptions = React.useMemo(() => {
    if (releases.length === 0 && namespaces.length === 0) {
      return {
        statusOptions: [],
        applicationOptions: [],
        releasePlanOptions: [],
        namespaceOptions: [],
        componentOptions: [],
        productOptions: [],
        productVersionOptions: [],
      };
    }
    const nsKeys = namespaces.map((ns) => ns.metadata.name);

    // When namespace count exceeds threshold and no namespaces are selected,
    // the table shows an empty state — filter options should also be empty
    // to avoid displaying stale counts alongside an empty table.
    const shouldShowEmptyOptions =
      namespaces.length > NAMESPACE_THRESHOLD &&
      selectedNamespaces.length === 0 &&
      releases.length > 0;

    // Filter releases to only include those from selected namespaces
    const releasesFromSelectedNamespaces = shouldShowEmptyOptions
      ? []
      : selectedNamespaces.length > 0
        ? releases.filter((mr) => selectedNamespaces.includes(mr.metadata.namespace))
        : releases;

    const buildOptionsWithNoValue = (
      options: { key: string; count?: number; label?: string }[],
      noValueLabel: string,
      missingCount: number,
    ) => {
      const filteredOptions = options.filter((option) => option.key !== 'undefined');
      if (missingCount > 0) {
        return [
          { key: noValueLabel, count: missingCount },
          { key: MENU_DIVIDER },
          ...filteredOptions,
        ];
      }
      return filteredOptions;
    };

    const applicationOptions = createFilterObj(
      releasesFromSelectedNamespaces,
      (mr) => mr?.metadata.labels[PipelineRunLabel.APPLICATION] ?? 'undefined',
      undefined,
      undefined,
      true,
    );
    const noApplication =
      applicationOptions.find((option) => option.key === 'undefined')?.count ?? 0;
    const applicationFilterOptions = buildOptionsWithNoValue(
      applicationOptions,
      'No application',
      noApplication,
    );

    const componentOptions = createFilterObj(
      releasesFromSelectedNamespaces,
      (mr) => mr?.metadata.labels[PipelineRunLabel.COMPONENT] ?? 'undefined',
      undefined,
      undefined,
      true,
    );
    const noComponent = componentOptions.find((option) => option.key === 'undefined')?.count ?? 0;
    const componentFilterOptions = buildOptionsWithNoValue(
      componentOptions,
      'No component',
      noComponent,
    );

    const productOptions = createFilterObj(
      releasesFromSelectedNamespaces,
      (mr) => mr?.product ?? 'undefined',
      undefined,
      undefined,
      true,
    );
    const noProduct = productOptions.find((option) => option.key === 'undefined')?.count ?? 0;
    const productFilterOptions = buildOptionsWithNoValue(productOptions, 'No product', noProduct);

    const productVersionOptions = createFilterObj(
      releasesFromSelectedNamespaces,
      (mr) => mr?.productVersion ?? 'undefined',
      undefined,
      undefined,
      true,
    );
    const noProductVersion =
      productVersionOptions.find((option) => option.key === 'undefined')?.count ?? 0;
    const productVersionFilterOptions = buildOptionsWithNoValue(
      productVersionOptions,
      'No product version',
      noProductVersion,
    );

    return {
      statusOptions: createFilterObj(
        releasesFromSelectedNamespaces,
        (mr) => getReleaseStatus(mr),
        statusList,
      ),
      applicationOptions: applicationFilterOptions,
      releasePlanOptions: createFilterObj(
        releasesFromSelectedNamespaces,
        (mr) => mr?.spec.releasePlan,
      ),
      namespaceOptions: createFilterObj(releases, (mr) => mr?.metadata.namespace, nsKeys),
      componentOptions: componentFilterOptions,
      productOptions: productFilterOptions,
      productVersionOptions: productVersionFilterOptions,
    };
  }, [releases, namespaces, selectedNamespaces]);

  const filteredData = React.useMemo(() => {
    let filtered = filterMonitoredReleases(releases, filters);

    if (filters.showLatest) {
      const { latestReleasesByComponent, releasesWithoutComponent } = filtered.reduce(
        (acc, release) => {
          const componentName = release.metadata?.labels?.[PipelineRunLabel.COMPONENT];

          if (componentName) {
            const existing = acc.latestReleasesByComponent[componentName];
            if (
              !existing ||
              new Date(existing.metadata.creationTimestamp) <
                new Date(release.metadata.creationTimestamp)
            ) {
              acc.latestReleasesByComponent[componentName] = release;
            }
          } else {
            acc.releasesWithoutComponent.push(release);
          }

          return acc;
        },
        {
          latestReleasesByComponent: {} as Record<string, MonitoredReleaseKind>,
          releasesWithoutComponent: [] as MonitoredReleaseKind[],
        },
      );

      // Use map to merge latest component releases and untagged ones
      filtered = [
        ...Object.values(latestReleasesByComponent),
        ...releasesWithoutComponent.map((r) => r),
      ];
    }

    return filtered;
  }, [releases, filters]);

  const sortedFilteredData = useSortedResources(
    filteredData,
    activeSortIndex,
    activeSortDirection,
    sortPaths,
  );

  const ReleasesListHeader = React.useMemo(
    () =>
      getReleasesListHeader(
        activeSortIndex,
        activeSortDirection,
        (_event: React.MouseEvent, index: number, direction: SortByDirection) => {
          setActiveSortIndex(index);
          setActiveSortDirection(direction);
        },
      ),
    [activeSortDirection, activeSortIndex],
  );

  const EmptyMsg = React.useCallback(
    () => <FilteredEmptyState onClearFilters={() => onClearFilters()} />,
    [onClearFilters],
  );

  if (error) {
    return getErrorState(error, loaded, 'applications');
  }

  const isFiltered =
    name.length > 0 ||
    statuses.length > 0 ||
    applications.length > 0 ||
    releasePlans.length > 0 ||
    selectedNamespaces.length > 0 ||
    components.length > 0 ||
    products.length > 0 ||
    productVersions.length > 0 ||
    filters.showLatest;

  // Show SelectNamespaceEmptyState when:
  // 1. Initial state: no namespaces have been fetched yet
  // 2. Namespace filter cleared: user cleared the namespace filter after having data
  const shouldShowNamespaceSelector =
    loaded &&
    namespaces.length > NAMESPACE_THRESHOLD &&
    (namespacesToFetch.length === 0 || selectedNamespaces.length === 0);

  // When namespace filter is cleared, show empty data to trigger NoDataEmptyMsg (SelectNamespaceEmptyState)
  const shouldShowEmptyForNamespaceFilter =
    namespaces.length > NAMESPACE_THRESHOLD &&
    selectedNamespaces.length === 0 &&
    releases.length > 0;

  const displayData = shouldShowEmptyForNamespaceFilter ? [] : sortedFilteredData;
  const unfilteredDisplayData = shouldShowEmptyForNamespaceFilter ? [] : releases;

  return (
    <PageLayout
      title="Release Monitor"
      description="The dashboard to monitor the releases you care about"
    >
      <PageSection isFilled={false}>
        {/* Fetch Releases and ReleasePlans from origin namespaces */}
        {loaded &&
          namespacesToFetch.map((nsName) => (
            <React.Fragment key={`origin-${nsName}`}>
              <ReleasesInNamespace
                namespace={nsName}
                onReleasesLoaded={handleReleasesLoaded}
                onError={handleError}
              />
              <ReleasePlansInNamespace
                namespace={nsName}
                onReleasePlansLoaded={handleReleasePlansLoaded}
                onError={handleError}
              />
            </React.Fragment>
          ))}
        {/* Fetch ReleasePlanAdmissions from target namespaces only */}
        {targetNamespaces.map((targetNs) => (
          <ReleasePlanAdmissionsInNamespace
            key={`rpa-${targetNs}`}
            namespace={targetNs}
            onReleasePlanAdmissionsLoaded={handleReleasePlanAdmissionsLoaded}
            onError={handleError}
          />
        ))}
        {(isFiltered ||
          releases.length > 0 ||
          namespacesToFetch.length > 0 ||
          (loaded && namespaces.length > NAMESPACE_THRESHOLD)) && (
          <>
            <MonitoredReleasesFilterToolbar
              filters={filters}
              setFilters={handleSetFilters}
              onClearFilters={onClearFilters}
              statusOptions={filterOptions.statusOptions}
              applicationOptions={filterOptions.applicationOptions}
              releasePlanOptions={filterOptions.releasePlanOptions}
              namespaceOptions={filterOptions.namespaceOptions}
              componentOptions={filterOptions.componentOptions}
              productOptions={filterOptions.productOptions}
              productVersionOptions={filterOptions.productVersionOptions}
            />
            <Flex justifyContent={{ default: 'justifyContentFlexEnd' }} className="pf-v6-u-mr-xl">
              <FlexItem>
                <Label
                  color="blue"
                  className="pf-v6-u-font-weight-bold"
                  data-test="release-count-label"
                >
                  {pluralize(displayData.length, 'release')}
                </Label>
              </FlexItem>
            </Flex>
          </>
        )}

        <Table
          virtualize
          data={displayData}
          unfilteredData={unfilteredDisplayData}
          EmptyMsg={EmptyMsg}
          NoDataEmptyMsg={
            shouldShowNamespaceSelector ? SelectNamespaceEmptyState : MonitoredReleaseEmptyState
          }
          aria-label="Release List"
          Header={ReleasesListHeader}
          Row={ReleaseListRow}
          loaded={!loading || releases.length > 0}
        />
      </PageSection>
    </PageLayout>
  );
};

export default ReleaseMonitorListView;
