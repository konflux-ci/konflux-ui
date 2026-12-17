import { Flex, FlexItem, Label, Tooltip } from '@patternfly/react-core';
import { ComponentLink } from '~/shared/components/component-link/ComponentLink';
import { SuccessIcon, WarningIcon } from '~/shared/components/status/icons';
import { type ColumnDefinition } from '~/shared/components/TableV2';
import { type ComponentKind, type NudgeMode, type NudgeRelationship } from '~/types';
import { getNudgeMode, isNudgeRelationshipStale, type MissingNudgeSides } from './nudging-utils';

export type NudgingTableMeta = {
  components?: ComponentKind[];
  missing?: MissingNudgeSides;
};

export const getNudgingTableColumns = (
  direction: 'outgoing' | 'incoming',
  namespace: string,
): ColumnDefinition<NudgeRelationship>[] => [
  {
    id: 'component',
    header: 'Component',
    accessorFn: (row) => (direction === 'outgoing' ? row.to : row.from),
    size: 1,
    nonHidable: true,
    cell: (info) => (
      <span data-test="nudging-component-name">
        <ComponentLink namespace={namespace} name={info.getValue() as string} />
      </span>
    ),
  },
  {
    id: 'mode',
    header: 'Mode',
    accessorFn: (row) => getNudgeMode(row),
    size: 1,
    nonHidable: true,
    cell: (info) => {
      const mode = info.getValue() as NudgeMode;
      return (
        <Label color={mode === 'immediate' ? 'grey' : 'blue'} data-test="nudging-mode">
          {mode}
        </Label>
      );
    },
  },
  {
    id: 'gatingGroup',
    header: 'Gating group',
    accessorFn: (row) => row.gatingGroup,
    size: 1,
    nonHidable: true,
    cell: (info) => {
      const gatingGroup = info.getValue() as string;
      return <span data-test="nudging-gating-group">{gatingGroup ?? '-'}</span>;
    },
  },
  {
    id: 'status',
    header: 'Status',
    size: 1,
    nonHidable: true,
    cell: (info) => {
      const meta = info.table.options.meta as NudgingTableMeta | undefined;
      const row = info.row.original;
      const stale = isNudgeRelationshipStale(row, meta?.components, meta?.missing);
      const staleReference = direction === 'outgoing' ? row.to : row.from;
      const tooltip = `${staleReference} is a stale reference`;

      return (
        <Flex
          spaceItems={{ default: 'spaceItemsSm' }}
          alignItems={{ default: 'alignItemsCenter' }}
          data-test="nudging-relationship-status"
        >
          <FlexItem>
            {stale ? (
              <Tooltip content={tooltip}>
                <span tabIndex={0} aria-label={tooltip}>
                  <WarningIcon data-test="nudging-status-warning-icon" aria-hidden />
                </span>
              </Tooltip>
            ) : (
              <SuccessIcon data-test="nudging-status-check-icon" aria-hidden />
            )}
          </FlexItem>
          <FlexItem>{stale ? 'Stale' : 'Active'}</FlexItem>
        </Flex>
      );
    },
  },
];
