import { Link, useParams } from 'react-router-dom';
import {
  GROUP_RELEASE_DETAILS_PATH,
  COMPONENT_DETAILS_V2_PATH,
  GROUP_SNAPSHOT_DETAILS_PATH,
  NAMESPACE_PIPELINE_RUN_DETAILS_PATH,
} from '@routes/paths';
import { RouterParams } from '@routes/utils';
import { PipelineRunLabel } from '~/consts/pipelinerun';
import { Timestamp } from '~/shared';
import { defineFilters } from '~/shared/components/Filter';
import { ColumnDefinition } from '~/shared/components/TableV2';
import { ReleaseKind } from '~/types';
import { nameSearchFilter } from '~/utils/common-filter-configs';
import { calculateDuration } from '~/utils/pipeline-utils';
import {
  getFinalPipelineRunFromRelease,
  getManagedPipelineRunFromRelease,
  getNamespaceAndPRName,
  getTenantCollectorPipelineRunFromRelease,
  getTenantPipelineRunFromRelease,
} from '~/utils/release-utils';
import ReleaseStatusCell from './ReleaseStatusCell';

export const RELEASES_LIST_COLUMN_STATE_KEY = 'releases-list';

export const COMPONENT_GROUP_RELEASES_LIST_COLUMN_STATE_KEY = 'component-group-releases-list';

export const RELEASES_LIST_FILTERS = defineFilters<ReleaseKind>()([nameSearchFilter]);

const ReleaseNameLink = ({ release }: { release: ReleaseKind }) => {
  const { groupName } = useParams<RouterParams>();
  return (
    <Link
      to={GROUP_RELEASE_DETAILS_PATH.createPath({
        workspaceName: release.metadata.namespace,
        groupName,
        releaseName: release.metadata.name,
      })}
    >
      {release.metadata.name}
    </Link>
  );
};

const SnapshotNameLink = ({ release }: { release: ReleaseKind }) => {
  const { groupName } = useParams<RouterParams>();
  if (!release.spec.snapshot || !release.metadata?.namespace || !groupName) return '-';
  return (
    <Link
      to={GROUP_SNAPSHOT_DETAILS_PATH.createPath({
        workspaceName: release.metadata?.namespace,
        groupName,
        snapshotName: release.spec.snapshot,
      })}
    >
      {release.spec.snapshot}
    </Link>
  );
};

const PipelineRunNameLink = ({
  release,
  releasePipelineRunReferenceGetter,
}: {
  release: ReleaseKind;
  releasePipelineRunReferenceGetter: (release: ReleaseKind) => string;
}) => {
  const [plrNamespace, plr] = getNamespaceAndPRName(releasePipelineRunReferenceGetter(release));
  if (!plr || !plrNamespace) return '-';
  return (
    <Link
      to={NAMESPACE_PIPELINE_RUN_DETAILS_PATH.createPath({
        workspaceName: plrNamespace,
        pipelineRunName: plr,
      })}
    >
      {plr}
    </Link>
  );
};

export const RELEASES_LIST_COLUMNS: ColumnDefinition<ReleaseKind>[] = [
  {
    id: 'name',
    header: 'Name',
    nonHidable: true,
    accessorFn: (obj) => obj.metadata?.name,
    cell: (info) => {
      const obj = info.row.original;
      return <ReleaseNameLink release={obj} />;
    },
  },
  {
    id: 'created',
    header: 'Created',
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
    accessorFn: (obj) => obj?.metadata?.labels?.[PipelineRunLabel.COMPONENT],
    cell: (info) => {
      const componentName = info.getValue() as string | undefined;
      if (!componentName) return '-';
      return (
        <Link
          to={COMPONENT_DETAILS_V2_PATH.createPath({
            workspaceName: info.row.original.metadata?.namespace,
            componentName,
          })}
        >
          {componentName}
        </Link>
      );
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
      />
    ),
  },
];
