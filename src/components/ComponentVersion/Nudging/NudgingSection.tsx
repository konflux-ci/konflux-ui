import * as React from 'react';
import { ExpandableSection, EmptyState } from '@patternfly/react-core';
import { useNudgeConfig } from '~/hooks/useNudgeConfig';
import { TableContainer, Table } from '~/shared/components/TableV2';
import { useNamespace } from '~/shared/providers/Namespace';
import { getErrorState } from '~/shared/utils/error-utils';
import { ComponentKind, NudgeRelationship } from '~/types';
import { getNudgingTableColumns } from './nudging-table-config';
import { getIncomingNudges, getOutgoingNudges } from './nudging-utils';

type NudgingSectionProps = {
  component: ComponentKind;
  direction: 'outgoing' | 'incoming';
  versionName: string | undefined;
};

const getRowId = (row: NudgeRelationship) =>
  JSON.stringify([
    row.from.component,
    row.from.version ?? '',
    row.to.component,
    row.to.version ?? '',
    row.mode ?? '',
  ]);

const SECTION_COPY = {
  outgoing: {
    title: 'Nudges',
    testId: 'nudges-section',
    empty: 'No outgoing nudge relationships.',
    errorLabel: 'outgoing nudges',
  },
  incoming: {
    title: 'Nudged by',
    testId: 'nudged-by-section',
    empty: 'No incoming nudge relationships.',
    errorLabel: 'incoming nudges',
  },
} as const;

const NudgingSection: React.FC<NudgingSectionProps> = ({ component, direction, versionName }) => {
  const namespace = useNamespace();
  const [nudgeConfig, loaded, error] = useNudgeConfig(namespace);
  const [expanded, setExpanded] = React.useState(true);

  const copy = SECTION_COPY[direction];
  const nudges = React.useMemo(
    () =>
      direction === 'outgoing'
        ? getOutgoingNudges(nudgeConfig, component.metadata?.name, versionName)
        : getIncomingNudges(nudgeConfig, component.metadata?.name, versionName),
    [direction, nudgeConfig, component.metadata?.name, versionName],
  );
  const columns = React.useMemo(
    () => getNudgingTableColumns(direction, namespace),
    [direction, namespace],
  );

  return (
    <div className="pf-v6-u-mt-md" data-test={copy.testId}>
      <ExpandableSection
        isExpanded={expanded}
        toggleContent={loaded && !error ? `${copy.title} (${nudges.length})` : copy.title}
        data-test={`${copy.testId}-toggle`}
        onToggle={() => setExpanded((x) => !x)}
      >
        {error ? (
          getErrorState(error, loaded, copy.errorLabel, true)
        ) : (
          <TableContainer
            data={nudges}
            unfilteredData={nudges}
            loaded={loaded}
            noDataState={
              <EmptyState
                titleText={copy.empty}
                headingLevel="h4"
                data-test={`${copy.testId}-empty-state`}
              />
            }
          >
            <Table
              data={nudges}
              columns={columns}
              getRowId={getRowId}
              aria-label={copy.title}
              data-test="nudging-table"
            />
          </TableContainer>
        )}
      </ExpandableSection>
    </div>
  );
};

export default React.memo(NudgingSection);
