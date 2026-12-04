import * as React from 'react';
import { Skeleton } from '@patternfly/react-core';
import { useVersionOnboardingState } from '~/hooks/useVersionOnboardingState';
import { ComponentKind } from '~/types';
import { VersionOnboardingState } from '~/utils/version-onboarding-utils';
import VersionOnboardingStatus from './VersionOnboardingStatus';

type VersionOnboardingCellProps = {
  component?: ComponentKind | null;
  version?: string;
};

const VersionOnboardingCell: React.FC<VersionOnboardingCellProps> = ({ component, version }) => {
  const [rawInfo, infoLoaded, infoError] = useVersionOnboardingState(component, version);
  if (!infoLoaded) {
    return <Skeleton width="140px" screenreaderText="Loading version onboarding status" />;
  }
  const info = infoError ? { state: VersionOnboardingState.StatusUnavailable } : rawInfo;
  return <VersionOnboardingStatus info={info} versionName={version} />;
};

export default VersionOnboardingCell;
