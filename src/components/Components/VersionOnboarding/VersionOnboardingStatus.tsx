import * as React from 'react';
import { Flex, FlexItem } from '@patternfly/react-core';
import ExternalLink from '~/shared/components/links/ExternalLink';
import {
  VersionOnboardingInfo,
  VersionOnboardingState,
  VersionOnboardingStatusComponents,
} from '~/utils/version-onboarding-utils';

type VersionOnboardingStatusProps = {
  info: VersionOnboardingInfo;
  versionName?: string;
};

const VersionOnboardingStatus: React.FC<VersionOnboardingStatusProps> = ({ info, versionName }) => {
  const { state, prUrl, message } = info;
  const prLinkText = state === VersionOnboardingState.SetupFailed ? 'View last PR' : 'View PR';

  return (
    <Flex>
      <FlexItem>
        <VersionOnboardingStatusComponents.StatusIconWithTextLabel
          status={state}
          tooltip={message}
        />
      </FlexItem>
      <FlexItem>
        {prUrl && (
          <>
            {' '}
            <ExternalLink
              href={prUrl}
              text={prLinkText}
              ariaLabel={versionName ? `${prLinkText} for ${versionName}` : undefined}
            />
          </>
        )}
      </FlexItem>
    </Flex>
  );
};

export default VersionOnboardingStatus;
