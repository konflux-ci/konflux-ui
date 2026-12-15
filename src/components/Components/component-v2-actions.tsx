import * as React from 'react';
import { ModalVariant } from '@patternfly/react-core';
import ErrorModal from '~/components/modal/ErrorModal';
import { useVersionOnboardingState } from '~/hooks/useVersionOnboardingState';
import { ComponentModelV2, ServiceAccountModel } from '~/models';
import { COMPONENT_LINKED_SECRETS_V2_PATH } from '~/routes/paths';
import { Action } from '~/shared/components/action-menu/types';
import { createModalLauncher } from '~/shared/components/modal/createModalLauncher';
import { useModalLauncher } from '~/shared/components/modal/ModalProvider';
import { useToast } from '~/shared/components/toast/ToastProvider';
import { useNamespace } from '~/shared/providers/Namespace';
import { ComponentKind } from '~/types';
import { startNewBuildV2 } from '~/utils/component-utils';
import { useAccessReviewForModel } from '~/utils/rbac';
import { requestConfigPr, VersionOnboardingState } from '~/utils/version-onboarding-utils';
import { createStartNewBuildModalLauncher } from './StartNewBuildModal';

export const useComponentV2Actions = (
  component?: ComponentKind,
  version?: string,
  showRequestConfigPrAction?: boolean,
): Action[] => {
  const namespace = useNamespace();
  const componentName = component?.metadata?.name;
  const showModal = useModalLauncher();
  const { addToast } = useToast();
  const [canManageLinkedSecrets] = useAccessReviewForModel(ServiceAccountModel, 'patch');
  const [canPatch] = useAccessReviewForModel(ComponentModelV2, 'patch');

  const [{ state }] = useVersionOnboardingState(component, version);

  return React.useMemo(() => {
    const actions: Action[] = [];

    if (!component) {
      return [];
    }
    // with a version, start the build for that version directly; without one,
    // open the modal to pick versions
    const startNewBuild: Action = {
      cta: version
        ? () =>
            startNewBuildV2(component, [version])?.catch((err) =>
              showModal(
                createModalLauncher(ErrorModal, {
                  'data-test': 'start-build-error-modal',
                  variant: ModalVariant.small,
                  title: 'Failed to start build',
                })({
                  errorMessage: err instanceof Error ? err.message : 'Failed to start build',
                }),
              ),
            )
        : () => showModal(createStartNewBuildModalLauncher(componentName)),
      id: `start-new-build-${componentName?.toLowerCase()}`,
      label: 'Start new build',
      disabled: !canPatch,
      disabledTooltip: "You don't have access to start a new build",
    };

    const requestConfigPrAction: Action | undefined =
      showRequestConfigPrAction && !!version
        ? {
            id: `request-config-pr-${version}`,
            label: 'Request config PR',
            cta: () =>
              requestConfigPr(component, version)?.catch((err) =>
                addToast({
                  title: 'Failed to request config PR',
                  variant: 'danger',
                  description: err instanceof Error ? err.message : 'Failed to request config PR',
                }),
              ),
            disabled: !canPatch || state === VersionOnboardingState.ConfigPrRequested,
            disabledTooltip: !canPatch
              ? "You don't have access to request a config PR"
              : state === VersionOnboardingState.ConfigPrRequested
                ? 'A config PR request is already in progress for this version'
                : undefined,
          }
        : undefined;

    actions.push(startNewBuild);

    actions.push({
      cta: {
        href: COMPONENT_LINKED_SECRETS_V2_PATH.createPath({
          workspaceName: namespace,
          componentName,
        }),
      },
      id: `linked-secrets-${componentName?.toLowerCase()}`,
      label: 'Manage linked secrets',
      disabled: !canManageLinkedSecrets,
      disabledTooltip: "You don't have access to manage linked secrets",
    });

    if (requestConfigPrAction) {
      actions.push(requestConfigPrAction);
    }

    return actions;
  }, [
    component,
    version,
    componentName,
    canPatch,
    showRequestConfigPrAction,
    state,
    namespace,
    canManageLinkedSecrets,
    showModal,
    addToast,
  ]);
};
