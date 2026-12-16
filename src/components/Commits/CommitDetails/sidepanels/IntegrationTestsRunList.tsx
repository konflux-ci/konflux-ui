import * as React from 'react';
import { Link } from 'react-router-dom';
import {
  DescriptionListDescription,
  DescriptionListGroup,
  DescriptionListTerm,
  Flex,
  FlexItem,
  List,
  ListItem,
} from '@patternfly/react-core';
import { StatusIconWithText } from '~/components/StatusIcon/StatusIcon';
import { PipelineRunKind } from '~/types';
import { PLRStatus } from '~/utils/plr-status-config';

export interface IntegrationTestsRunListProps {
  /** Test pipeline runs of one integration test scenario, already filtered. */
  pipelineRuns: PipelineRunKind[];
  /** Context-specific PipelineRun details path for one run. */
  getRunPath: (plr: PipelineRunKind) => string;
}

/**
 * Presentational history of test pipeline runs for one integration test
 * scenario. The context wrappers own fetching and filtering; the link
 * target is the only context-specific surface, passed as `getRunPath`.
 */
export const IntegrationTestsRunList: React.FC<IntegrationTestsRunListProps> = ({
  pipelineRuns,
  getRunPath,
}) => {
  if (pipelineRuns.length === 0) {
    return null;
  }

  return (
    <DescriptionListGroup>
      <DescriptionListTerm>Test pipeline runs</DescriptionListTerm>
      <DescriptionListDescription>
        <List isPlain>
          {pipelineRuns.map((plr) => {
            const plrName = plr.metadata?.name ?? '';
            const status = PLRStatus.registry.deriveStatus(plr);
            return (
              <ListItem key={plrName} data-test={`pipeline-run-row-${plrName}`}>
                <Flex
                  alignItems={{ default: 'alignItemsCenter' }}
                  gap={{ default: 'gapSm' }}
                  flexWrap={{ default: 'wrap' }}
                >
                  <FlexItem>
                    <StatusIconWithText
                      status={status}
                      dataTestAttribute={`pipeline-run-status-${plrName}`}
                    />
                  </FlexItem>
                  <FlexItem>
                    <Link to={getRunPath(plr)} aria-label={`${plrName}, ${status}`}>
                      {plrName}
                    </Link>
                  </FlexItem>
                </Flex>
              </ListItem>
            );
          })}
        </List>
      </DescriptionListDescription>
    </DescriptionListGroup>
  );
};

/**
 * Failure line for a fetch error — keeps the section visible when loading
 * failed, so a failure is distinguishable from "no test runs exist".
 */
export const IntegrationTestsRunListError: React.FC = () => (
  <DescriptionListGroup>
    <DescriptionListTerm>Test pipeline runs</DescriptionListTerm>
    <DescriptionListDescription>Failed to load test pipeline runs</DescriptionListDescription>
  </DescriptionListGroup>
);
