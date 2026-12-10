import * as React from 'react';
import { Flex, FlexItem, Popover, PopoverPosition } from '@patternfly/react-core';
import { HelpIcon } from '@patternfly/react-icons/dist/esm/icons/help-icon';
import AnalyticsButton from '~/components/AnalyticsButton/AnalyticsButton';
import {
  VERSION_ONBOARDING_STATUS_REGISTRY,
  VersionOnboardingState,
  VersionOnboardingStatusComponents,
} from '~/utils/version-onboarding-utils';

const VersionOnboardingStatusLegend: React.FC = () => (
  <Popover
    aria-label="Version onboarding statuses explained"
    hasAutoWidth
    appendTo={() => document.body}
    position={PopoverPosition.bottom}
    bodyContent={
      <Flex direction={{ default: 'column' }} spaceItems={{ default: 'spaceItemsMd' }}>
        {Object.values(VersionOnboardingState).map((state) => (
          <FlexItem key={state}>
            <Flex direction={{ default: 'row' }} spaceItems={{ default: 'spaceItemsSm' }}>
              <FlexItem>
                <VersionOnboardingStatusComponents.StatusIconWithTextLabel status={state} />
              </FlexItem>
              <FlexItem>{VERSION_ONBOARDING_STATUS_REGISTRY.getDescription(state)}</FlexItem>
            </Flex>
          </FlexItem>
        ))}
      </Flex>
    }
  >
    <AnalyticsButton variant="plain" aria-label="Version onboarding statuses explained" isInline>
      <HelpIcon />
    </AnalyticsButton>
  </Popover>
);

export default VersionOnboardingStatusLegend;
