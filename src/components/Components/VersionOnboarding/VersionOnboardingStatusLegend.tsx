import * as React from 'react';
import { Flex, FlexItem, Popover, PopoverPosition } from '@patternfly/react-core';
import { HelpIcon } from '@patternfly/react-icons/dist/esm/icons/help-icon';
import AnalyticsButton from '~/components/AnalyticsButton/AnalyticsButton';
import { VersionOnboardingState } from '~/utils/version-onboarding-utils';
import VersionOnboardingLabel, { LABEL_VISUALS } from './VersionOnboardingLabel';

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
                <VersionOnboardingLabel state={state} />
              </FlexItem>
              <FlexItem>{LABEL_VISUALS[state].description}</FlexItem>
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
