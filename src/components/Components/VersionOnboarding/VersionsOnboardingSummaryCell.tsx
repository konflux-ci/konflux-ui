import * as React from 'react';
import { Link } from 'react-router-dom';
import { Flex, FlexItem, Skeleton } from '@patternfly/react-core';
import { COMPONENT_VERSIONS_PATH } from '@routes/paths';
import { useComponentVersionsOnboardingSummary } from '~/hooks/useComponentVersionsOnboardingSummary';
import { ComponentKind } from '~/types';
import {
  VERSION_ONBOARDING_STATUS_REGISTRY,
  VersionOnboardingState,
} from '~/utils/version-onboarding-utils';

type VersionsOnboardingSummaryCellProps = {
  component: ComponentKind;
};

const VersionsOnboardingSummaryCell: React.FC<VersionsOnboardingSummaryCellProps> = ({
  component,
}) => {
  const [{ total, onboardedCount, secondaryCounts }, loaded, error] =
    useComponentVersionsOnboardingSummary(component);

  return (
    <Link
      data-test="version-onboarding-summary"
      to={COMPONENT_VERSIONS_PATH.createPath({
        workspaceName: component.metadata?.namespace,
        componentName: component.metadata?.name ?? '',
      })}
    >
      {!loaded ? (
        <Skeleton width="140px" screenreaderText="Loading version onboarding status" />
      ) : error ? (
        <span>Unable to verify</span>
      ) : (
        <Flex>
          <FlexItem>
            <span>
              {onboardedCount}/{total} onboarded
            </span>
          </FlexItem>
          <FlexItem>
            <Flex direction={{ default: 'row' }} spaceItems={{ default: 'spaceItemsSm' }}>
              {Object.values(VersionOnboardingState).map((state) => {
                const count = secondaryCounts[state];
                if (!count) {
                  return null;
                }
                return (
                  <React.Fragment key={state}>
                    <FlexItem>
                      <span>
                        {count} {VERSION_ONBOARDING_STATUS_REGISTRY.getLabel(state)}
                      </span>
                    </FlexItem>
                  </React.Fragment>
                );
              })}
            </Flex>
          </FlexItem>
        </Flex>
      )}
    </Link>
  );
};

export default VersionsOnboardingSummaryCell;
