import * as React from 'react';
import {
  Button,
  ButtonVariant,
  DescriptionList,
  DescriptionListDescription,
  DescriptionListGroup,
  DescriptionListTerm,
  Flex,
  FlexItem,
} from '@patternfly/react-core';
import ComponentPACStateLabel from '~/components/CustomizedPipeline/ComponentPACStateLabel';
import { createCustomizeComponentPipelineModalLauncher } from '~/components/CustomizedPipeline/CustomizePipelinesModal';
import HelpPopover from '~/components/HelpPopover';
import { useModalLauncher } from '~/components/modal/ModalProvider';
import usePACState, { PACState } from '~/hooks/usePACState';
import { useNamespace } from '~/shared/providers/Namespace';
import { ComponentKind } from '~/types';
import { TrackEvents, useTrackEvent } from '~/utils/analytics';

type ComponentBuildSettingsProps = {
  component: ComponentKind;
};

export const getHelpPopoverText = (pacState) => {
  return pacState === PACState.disabled
    ? 'Trigger a new build manually from the component’s action menu. To enable an automatic trigger with every commit, upgrade to the Custom build pipeline plan.'
    : 'A new build pipeline run is automatically triggered with every commit to the source code.';
};

export const getBuildTriggerText = (pacState) => {
  return pacState === PACState.disabled ? 'Manual' : 'Automatic';
};

const ComponentBuildSettings: React.FC<React.PropsWithChildren<ComponentBuildSettingsProps>> = ({
  component,
}) => {
  const namespace = useNamespace();
  const track = useTrackEvent();
  const showModal = useModalLauncher();
  const pacState = usePACState(component);
  const helpPopoverText = getHelpPopoverText(pacState);
  const buildTriggerText = getBuildTriggerText(pacState);

  const customizePipeline = () => {
    track(TrackEvents.ButtonClicked, {
      link_name: 'manage-build-pipeline',
      link_location: 'component-list-label',
      component_name: component.metadata.name,
      app_name: component.spec.application,
      namespace,
    });
    showModal(
      createCustomizeComponentPipelineModalLauncher(
        component.metadata.name,
        component.metadata.namespace,
      ),
    );
  };

  return (
    <>
      <Flex direction={{ default: 'row' }}>
        <FlexItem style={{ flex: 1 }}>
          <DescriptionList
            columnModifier={{
              default: '1Col',
            }}
          >
            <DescriptionListGroup>
              <DescriptionListTerm>Build pipeline plan</DescriptionListTerm>
              <DescriptionListDescription data-test="edit-build-pipeline">
                <ComponentPACStateLabel component={component} enableAction />
                {` `}
                <Button variant={ButtonVariant.link} isInline onClick={customizePipeline}>
                  Edit build pipeline plan
                </Button>
              </DescriptionListDescription>
            </DescriptionListGroup>
          </DescriptionList>
        </FlexItem>
        <FlexItem style={{ flex: 1 }}>
          <DescriptionList
            columnModifier={{
              default: '1Col',
            }}
          >
            <DescriptionListGroup>
              <DescriptionListTerm>
                Build trigger <HelpPopover bodyContent={helpPopoverText} />
              </DescriptionListTerm>
              <DescriptionListDescription>{buildTriggerText}</DescriptionListDescription>
            </DescriptionListGroup>
          </DescriptionList>
        </FlexItem>
      </Flex>
    </>
  );
};

export default React.memo(ComponentBuildSettings);
