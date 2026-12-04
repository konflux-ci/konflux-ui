import * as React from 'react';
import { Label } from '@patternfly/react-core';
import { CheckCircleIcon } from '@patternfly/react-icons/dist/esm/icons/check-circle-icon';
import { ExclamationCircleIcon } from '@patternfly/react-icons/dist/esm/icons/exclamation-circle-icon';
import { ExclamationTriangleIcon } from '@patternfly/react-icons/dist/esm/icons/exclamation-triangle-icon';
import { RhUiPendingIcon } from '@patternfly/react-icons/dist/esm/icons/rh-ui-pending-icon';
import { RhUiSyncIcon } from '@patternfly/react-icons/dist/esm/icons/rh-ui-sync-icon';
import {
  VERSION_ONBOARDING_STATUS_REGISTRY,
  VersionOnboardingState,
} from '~/utils/version-onboarding-utils';

// text and color come from VERSION_ONBOARDING_STATUS_REGISTRY; this map holds the
// visuals the registry has no concept of: the icon and the legend description
export type LabelVisual = {
  icon: React.ReactNode;
  description: string;
};

const warningIconColor = 'var(--pf-t--global--color--status--warning--default)';
const successIconColor = 'var(--pf-t--global--color--status--success--default)';
const dangerIconColor = 'var(--pf-t--global--color--status--danger--default)';
const orangeIconColor = 'var(--pf-t--global--color--nonstatus--orange--clicked)';
const blackIconColor = 'var(--pf-t--global--icon--color--nonstatus--on-gray--default)';

export const LABEL_VISUALS: Record<VersionOnboardingState, LabelVisual> = {
  [VersionOnboardingState.PendingOnboarding]: {
    icon: <RhUiSyncIcon style={{ color: orangeIconColor }} />,
    description:
      'No onboarding has happened yet for this version. Request a config PR to start setting it up.',
  },
  [VersionOnboardingState.ConfigPrRequested]: {
    icon: <RhUiSyncIcon style={{ color: orangeIconColor }} />,
    description: 'A config PR has been requested for this version and is being prepared.',
  },
  [VersionOnboardingState.AwaitingPrMerge]: {
    icon: <RhUiSyncIcon style={{ color: orangeIconColor }} />,
    description:
      'We could not confirm the config PR was merged. If it is still open, merge it to finish onboarding this version.',
  },
  [VersionOnboardingState.Onboarded]: {
    icon: <CheckCircleIcon style={{ color: successIconColor }} />,
    description: 'The config PR was merged and this version is fully onboarded.',
  },
  [VersionOnboardingState.PrClosedWithoutMerge]: {
    icon: <ExclamationTriangleIcon style={{ color: warningIconColor }} />,
    description: 'The config PR was closed without being merged. Request a new one to retry.',
  },
  [VersionOnboardingState.SetupFailed]: {
    icon: <ExclamationCircleIcon style={{ color: dangerIconColor }} />,
    description: 'Onboarding failed. The label includes additional error details.',
  },
  [VersionOnboardingState.ConfigurationNotVerified]: {
    icon: <RhUiPendingIcon style={{ color: blackIconColor }} />,
    description:
      'Onboarding finished without creating a config PR, so no pipeline configuration was verified for this version.',
  },
  [VersionOnboardingState.PrStateUnknown]: {
    icon: <RhUiPendingIcon style={{ color: blackIconColor }} />,
    description: "The state of this version's config PR could not be determined.",
  },
  [VersionOnboardingState.StatusUnavailable]: {
    icon: <RhUiPendingIcon style={{ color: blackIconColor }} />,
    description: 'The onboarding status could not be loaded for this version.',
  },
};

type VersionOnboardingLabelProps = {
  state: VersionOnboardingState;
  prefixText?: string;
};

const VersionOnboardingLabel: React.FC<VersionOnboardingLabelProps> = ({ state, prefixText }) => {
  const { icon } = LABEL_VISUALS[state];
  return (
    <Label
      variant="outline"
      color={VERSION_ONBOARDING_STATUS_REGISTRY.getColorName(state)}
      icon={icon}
    >
      {prefixText && `${prefixText} `}
      {VERSION_ONBOARDING_STATUS_REGISTRY.getLabel(state)}
    </Label>
  );
};

export default VersionOnboardingLabel;
