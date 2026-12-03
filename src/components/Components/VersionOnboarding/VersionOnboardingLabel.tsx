import * as React from 'react';
import { Label, LabelProps } from '@patternfly/react-core';
import { CheckCircleIcon } from '@patternfly/react-icons/dist/esm/icons/check-circle-icon';
import { ExclamationCircleIcon } from '@patternfly/react-icons/dist/esm/icons/exclamation-circle-icon';
import { ExclamationTriangleIcon } from '@patternfly/react-icons/dist/esm/icons/exclamation-triangle-icon';
import { RhUiPendingIcon } from '@patternfly/react-icons/dist/esm/icons/rh-ui-pending-icon';
import { RhUiSyncIcon } from '@patternfly/react-icons/dist/esm/icons/rh-ui-sync-icon';
import { VersionOnboardingState } from '~/utils/version-onboarding-utils';

export type LabelVisual = Pick<LabelProps, 'status' | 'color' | 'icon'> & {
  text: string;
  description: string;
};

const warningIconColor = 'var(--pf-t--global--color--status--warning--default)';
const successIconColor = 'var(--pf-t--global--color--status--success--default)';
const dangerIconColor = 'var(--pf-t--global--color--status--danger--default)';
const orangeIconColor = 'var(--pf-t--global--color--nonstatus--orange--clicked)';
const blackIconColor = 'var(--pf-t--global--icon--color--nonstatus--on-gray--default)';

export const LABEL_VISUALS: Record<VersionOnboardingState, LabelVisual> = {
  [VersionOnboardingState.PendingOnboarding]: {
    color: 'blue',
    icon: <RhUiSyncIcon style={{ color: orangeIconColor }} />,
    text: 'Pending onboarding',
    description:
      'No onboarding has happened yet for this version. Request a config PR to start setting it up.',
  },
  [VersionOnboardingState.ConfigPrRequested]: {
    color: 'blue',
    icon: <RhUiSyncIcon style={{ color: orangeIconColor }} />,
    text: 'Config PR requested',
    description: 'A config PR has been requested for this version and is being prepared.',
  },
  [VersionOnboardingState.AwaitingPrMerge]: {
    color: 'blue',
    icon: <RhUiSyncIcon style={{ color: orangeIconColor }} />,
    text: 'Awaiting PR merge',
    description:
      'We could not confirm the config PR was merged. If it is still open, merge it to finish onboarding this version.',
  },
  [VersionOnboardingState.Onboarded]: {
    color: 'green',
    icon: <CheckCircleIcon style={{ color: successIconColor }} />,
    text: 'Onboarded',
    description: 'The config PR was merged and this version is fully onboarded.',
  },
  [VersionOnboardingState.PrClosedWithoutMerge]: {
    color: 'yellow',
    icon: <ExclamationTriangleIcon style={{ color: warningIconColor }} />,
    text: 'PR closed without merge',
    description: 'The config PR was closed without being merged. Request a new one to retry.',
  },
  [VersionOnboardingState.SetupFailed]: {
    color: 'red',
    icon: <ExclamationCircleIcon style={{ color: dangerIconColor }} />,
    text: 'Setup failed',
    description: 'Onboarding failed. The label includes additional error details.',
  },
  [VersionOnboardingState.ConfigurationNotVerified]: {
    color: 'grey',
    icon: <RhUiPendingIcon style={{ color: blackIconColor }} />,
    text: 'Configuration not verified',
    description:
      'Onboarding finished without creating a config PR, so no pipeline configuration was verified for this version.',
  },
  [VersionOnboardingState.PrStateUnknown]: {
    color: 'grey',
    icon: <RhUiPendingIcon style={{ color: blackIconColor }} />,
    text: 'PR state unknown',
    description: "The state of this version's config PR could not be determined.",
  },
  [VersionOnboardingState.StatusUnavailable]: {
    color: 'grey',
    icon: <RhUiPendingIcon style={{ color: blackIconColor }} />,
    text: 'Status unavailable',
    description: 'The onboarding status could not be loaded for this version.',
  },
};

type VersionOnboardingLabelProps = {
  state: VersionOnboardingState;
  prefixText?: string;
};

const VersionOnboardingLabel: React.FC<VersionOnboardingLabelProps> = ({ state, prefixText }) => {
  const { status, color, icon, text } = LABEL_VISUALS[state];
  return (
    <Label variant="outline" status={status} color={color} icon={icon}>
      {prefixText && `${prefixText} `}
      {text}
    </Label>
  );
};

export default VersionOnboardingLabel;
