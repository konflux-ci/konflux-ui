import { Link, To, useParams } from 'react-router-dom';
import {
  GROUP_RELEASE_DETAILS_PATH,
  COMPONENT_DETAILS_V2_PATH,
  GROUP_SNAPSHOT_DETAILS_PATH,
  NAMESPACE_PIPELINE_RUN_DETAILS_PATH,
  APPLICATION_RELEASE_DETAILS_PATH,
  APPLICATION_RELEASE_LIST_PATH,
  COMPONENT_DETAILS_PATH,
  SNAPSHOT_DETAILS_PATH,
  PIPELINERUN_DETAILS_PATH,
} from '@routes/paths';
import { RouterParams } from '@routes/utils';
import { useReleaseActions } from '~/components/Releases/release-actions';
import { PipelineRunLabel } from '~/consts/pipelinerun';
import { Timestamp } from '~/shared';
import ActionMenu from '~/shared/components/action-menu/ActionMenu';
import { defineFilters } from '~/shared/components/Filter';
import { ColumnDefinition } from '~/shared/components/TableV2';
import { useNamespace } from '~/shared/providers/Namespace';
import { ReleaseKind } from '~/types';
import { calculateDuration } from '~/utils/pipeline-utils';
import {
  getFinalPipelineRunFromRelease,
  getManagedPipelineRunFromRelease,
  getNamespaceAndPRName,
  getTenantCollectorPipelineRunFromRelease,
  getTenantPipelineRunFromRelease,
} from '~/utils/release-utils';
import { textMatch } from '~/utils/text-filter-utils';
import ReleaseStatusCell from './ReleaseStatusCell';

export const RELEASES_LIST_COLUMN_STATE_KEY = 'releases-list';

export const COMPONENT_GROUP_RELEASES_LIST_COLUMN_STATE_KEY = 'component-group-releases-list';

export const RELEASES_LIST_FILTERS = defineFilters<ReleaseKind>()([
  {
    type: 'switchableSearch',
    param: 'searchField',
    label: 'Search',
    group: 'search',
    fields: [
      {
        label: 'Name',
        value: 'name',
        param: 'name',
        filterFn: (release, value) => textMatch(release.metadata?.name ?? '', value),
      },
      {
        label: 'Release Plan',
        value: 'releasePlan',
        param: 'releasePlan',
        filterFn: (release, value) => textMatch(release.spec.releasePlan ?? '', value),
      },
      {
        label: 'Release Snapshot',
        value: 'releaseSnapshot',
        param: 'releaseSnapshot',
        filterFn: (release, value) => textMatch(release.spec.snapshot ?? '', value),
      },
    ],
  },
]);

const ReleaseNameLink = ({ release }: { release: ReleaseKind }) => {
  const { groupName, applicationName } = useParams<RouterParams>();

  if (!release.metadata?.name || !release.metadata?.namespace) return '-';

  const to: To = groupName
    ? GROUP_RELEASE_DETAILS_PATH.createPath({
        workspaceName: release.metadata?.namespace,
        groupName,
        releaseName: release.metadata?.name,
      })
    : APPLICATION_RELEASE_DETAILS_PATH.createPath({
        workspaceName: release.metadata?.namespace,
        applicationName,
        releaseName: release.metadata?.name,
      });

  return <Link to={to}>{release.metadata.name}</Link>;
};

const SnapshotNameLink = ({ release }: { release: ReleaseKind }) => {
  const { groupName, applicationName } = useParams<RouterParams>();

  if (!release.spec.snapshot || !release.metadata?.namespace || (!groupName && !applicationName)) {
    return '-';
  }

  const to: To = groupName
    ? GROUP_SNAPSHOT_DETAILS_PATH.createPath({
        workspaceName: release.metadata?.namespace,
        groupName,
        snapshotName: release.spec.snapshot,
      })
    : SNAPSHOT_DETAILS_PATH.createPath({
        workspaceName: release.metadata?.namespace,
        applicationName,
        snapshotName: release.spec.snapshot,
      });

  return <Link to={to}>{release.spec.snapshot}</Link>;
};

const PipelineRunNameLink = ({
  release,
  releasePipelineRunReferenceGetter,
  withBackButton = false,
}: {
  release: ReleaseKind;
  releasePipelineRunReferenceGetter: (release: ReleaseKind) => string;
  withBackButton?: boolean;
}) => {
  const params = useParams<RouterParams>();
  const groupName = params.groupName ?? '';
  const applicationName = params.applicationName ?? '';
  const namespace = useNamespace();

  const [plrNamespace, plr] = getNamespaceAndPRName(releasePipelineRunReferenceGetter(release));

  if (!plr || !plrNamespace) return '-';

  const backButtonState =
    withBackButton && !groupName && applicationName && plrNamespace !== namespace
      ? {
          backButtonLink: APPLICATION_RELEASE_LIST_PATH.createPath({
            workspaceName: namespace,
            applicationName,
          }),
          backButtonText: 'Back to release list',
        }
      : undefined;

  const to: To = groupName
    ? NAMESPACE_PIPELINE_RUN_DETAILS_PATH.createPath({
        workspaceName: plrNamespace,
        pipelineRunName: plr,
      })
    : PIPELINERUN_DETAILS_PATH.createPath({
        workspaceName: plrNamespace,
        applicationName,
        pipelineRunName: plr,
      });

  return (
    <Link to={to} state={backButtonState}>
      {plr}
    </Link>
  );
};

const ComponentNameLink = ({ release }: { release: ReleaseKind }) => {
  const { groupName, applicationName } = useParams<RouterParams>();

  // TODO: this is temporary until we handle release metadata labels similarly to getPipelineRunMetadata util
  const componentName = release.metadata?.labels?.[PipelineRunLabel.COMPONENT];

  if (!componentName || !release.metadata?.namespace) return '-';

  const to: To = groupName
    ? COMPONENT_DETAILS_V2_PATH.createPath({
        workspaceName: release.metadata?.namespace,
        componentName,
      })
    : COMPONENT_DETAILS_PATH.createPath({
        workspaceName: release.metadata?.namespace,
        applicationName,
        componentName,
      });

  return <Link to={to}>{componentName}</Link>;
};

export const RELEASES_LIST_COLUMNS: ColumnDefinition<ReleaseKind>[] = [
  {
    id: 'name',
    header: 'Name',
    nonHidable: true,
    sortable: true,
    accessorFn: (obj) => obj.metadata?.name,
    cell: (info) => {
      const obj = info.row.original;
      return <ReleaseNameLink release={obj} />;
    },
  },
  {
    id: 'created',
    header: 'Created',
    sortable: true,
    accessorFn: (obj) => obj.metadata?.creationTimestamp,
    cell: (info) => {
      return <Timestamp timestamp={info.getValue() as string} />;
    },
  },
  {
    id: 'duration',
    header: 'Duration',
    accessorFn: (obj) =>
      obj.status?.startTime != null
        ? calculateDuration(
            typeof obj.status?.startTime === 'string' ? obj.status?.startTime : '',
            typeof obj.status?.completionTime === 'string' ? obj.status?.completionTime : '',
          )
        : '-',
  },
  {
    id: 'status',
    header: 'Status',
    accessorFn: () => null,
    cell: (info) => {
      const obj = info.row.original;
      return <ReleaseStatusCell release={obj} />;
    },
  },
  {
    id: 'component',
    header: 'Component',
    // TODO: this is temporary until we handle release metadata labels similarly to getPipelineRunMetadata util
    accessorFn: (obj) => obj?.metadata?.labels?.[PipelineRunLabel.COMPONENT],
    cell: (info) => {
      return <ComponentNameLink release={info.row.original} />;
    },
  },
  {
    id: 'releasePlan',
    header: 'Release Plan',
    accessorFn: (obj) => obj.spec.releasePlan ?? '-',
  },
  {
    id: 'releaseSnapshot',
    header: 'Release Snapshot',
    accessorFn: (obj) => obj.spec.snapshot,
    cell: (info) => {
      const obj = info.row.original;
      return <SnapshotNameLink release={obj} />;
    },
  },
  {
    id: 'tenantCollectorPipelineRun',
    header: 'Tenant Collector',
    accessorFn: (obj) => {
      const [tenantCollectorPrNamespace, tenantCollectorPipelineRun] = getNamespaceAndPRName(
        getTenantCollectorPipelineRunFromRelease(obj),
      );
      if (!tenantCollectorPrNamespace || !tenantCollectorPipelineRun) return;
      return tenantCollectorPipelineRun;
    },
    cell: (info) => (
      <PipelineRunNameLink
        release={info.row.original}
        releasePipelineRunReferenceGetter={getTenantCollectorPipelineRunFromRelease}
      />
    ),
  },
  {
    id: 'tenantPipelineRun',
    header: 'Tenant Pipeline',
    accessorFn: (obj) => {
      const [tenantPrNamespace, tenantPipelineRun] = getNamespaceAndPRName(
        getTenantPipelineRunFromRelease(obj),
      );
      if (!tenantPrNamespace || !tenantPipelineRun) return;
      return tenantPipelineRun;
    },
    cell: (info) => (
      <PipelineRunNameLink
        release={info.row.original}
        releasePipelineRunReferenceGetter={getTenantPipelineRunFromRelease}
      />
    ),
  },

  {
    id: 'managedPipelineRun',
    header: 'Managed Pipeline',
    accessorFn: (obj) => {
      const [managedPrNamespace, managedPipelineRun] = getNamespaceAndPRName(
        getManagedPipelineRunFromRelease(obj),
      );
      if (!managedPrNamespace || !managedPipelineRun) return;
      return managedPipelineRun;
    },
    cell: (info) => (
      <PipelineRunNameLink
        release={info.row.original}
        releasePipelineRunReferenceGetter={getManagedPipelineRunFromRelease}
        withBackButton
      />
    ),
  },

  {
    id: 'finalPipelineRun',
    header: 'Final Pipeline',
    accessorFn: (obj) => {
      const [finalPrNamespace, finalPipelineRun] = getNamespaceAndPRName(
        getFinalPipelineRunFromRelease(obj),
      );
      if (!finalPrNamespace || !finalPipelineRun) return;
      return finalPipelineRun;
    },
    cell: (info) => (
      <PipelineRunNameLink
        release={info.row.original}
        releasePipelineRunReferenceGetter={getFinalPipelineRunFromRelease}
        withBackButton
      />
    ),
  },
];

const ReleaseActionsCell = ({ release }: { release: ReleaseKind }) => {
  const actions = useReleaseActions(release);
  return <ActionMenu actions={actions} />;
};

export const APPLICATION_RELEASES_LIST_COLUMNS: ColumnDefinition<ReleaseKind>[] = [
  ...RELEASES_LIST_COLUMNS,
  {
    id: 'actions',
    header: '',
    accessorFn: () => null,
    cell: (info) => <ReleaseActionsCell release={info.row.original} />,
    nonHidable: true,
    pinned: 'end',
  },
];
