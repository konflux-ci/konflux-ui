import * as React from 'react';
import { Flex, FlexItem, Tooltip } from '@patternfly/react-core';
import ExternalLink from '~/shared/components/links/ExternalLink';
import { VersionOnboardingInfo, VersionOnboardingState } from '~/utils/version-onboarding-utils';
import VersionOnboardingLabel from './VersionOnboardingLabel';

type VersionOnboardingStatusProps = {
  info: VersionOnboardingInfo;
  versionName?: string;
};

const VersionOnboardingLabelWithTooltip: React.FC<{
  state: VersionOnboardingState;
  message?: string;
}> = ({ state, message }) => {
  return message ? (
    <Tooltip content={message}>
      <span tabIndex={0}>
        <VersionOnboardingLabel state={state} />
      </span>
    </Tooltip>
  ) : (
    <VersionOnboardingLabel state={state} />
  );
};

const VersionOnboardingStatus: React.FC<VersionOnboardingStatusProps> = ({ info, versionName }) => {
  const { state, prUrl, message } = info;
  const prLinkText = state === VersionOnboardingState.SetupFailed ? 'View last PR' : 'View PR';

  return (
    <Flex>
      <FlexItem>
        <VersionOnboardingLabelWithTooltip state={state} message={message} />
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
