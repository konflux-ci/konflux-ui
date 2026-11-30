import * as React from 'react';
import {
  Button,
  ButtonType,
  Checkbox,
  Form,
  FormHelperText,
  FormGroup,
  PanelFooter,
  Content,
  TextInput,
  ContentVariants,
  Tooltip,
  HelperTextItem,
  HelperText,
} from '@patternfly/react-core';
import { OutlinedQuestionCircleIcon } from '@patternfly/react-icons/dist/esm/icons/outlined-question-circle-icon';

interface SubmitValues {
  title: string;
  description: string;
  additionalInfo?: boolean;
}

export interface BugRFESectionProps {
  onBack: () => void;
  onClose: () => void;
  onSubmit: (values: SubmitValues) => void;
  heading: string;
  description: React.ReactElement | string;
  isAdditionalInfo?: boolean;
  descriptionTooltip?: string;
}

const BugRFESection: React.FC<BugRFESectionProps> = ({
  onClose,
  onBack,
  onSubmit,
  heading,
  description: sectionDescription,
  isAdditionalInfo = false,
  descriptionTooltip,
}) => {
  const [additionalInfo, setAdditionalInfo] = React.useState<boolean>(false);
  const [title, setTitle] = React.useState<string>('');
  const [description, setDescription] = React.useState<string>('');
  const [touched, setTouched] = React.useState<{ title: boolean; description: boolean }>({
    title: false,
    description: false,
  });

  return (
    <>
      <div className="feedback-modal__panel-header" data-test="bug-rfe-form">
        <Content>
          <Content component={ContentVariants.h1}>{heading}</Content>
        </Content>
        <Content className="feedback-modal__spacer-bottom">
          <Content component={ContentVariants.small}>{sectionDescription}</Content>
        </Content>
      </div>
      <Form
        className="feedback-modal__form"
        onSubmit={(e: React.FormEvent) => {
          e.preventDefault();
          onSubmit({
            title,
            description,
            additionalInfo,
          });
        }}
      >
        <div className="feedback-modal__content-main">
          <FormGroup className="feedback-modal__input-field" label="Title">
            <TextInput
              id="title"
              name="title"
              aria-label="Title"
              label="Title"
              data-test="issue-title"
              required
              value={title}
              onChange={(_e, val: string) => {
                setTitle(val);
                if (!touched.title) {
                  setTouched({ ...touched, title: true });
                }
              }}
              maxLength={256}
            />
            {touched.title && title.length < 1 && (
              <FormHelperText>
                <HelperText>
                  <HelperTextItem variant="error">Required*</HelperTextItem>
                </HelperText>
              </FormHelperText>
            )}
          </FormGroup>
          <FormGroup
            className="feedback-modal__input-field"
            label={
              <>
                Please provide detailed description{' '}
                <Tooltip content={descriptionTooltip}>
                  <OutlinedQuestionCircleIcon />
                </Tooltip>
              </>
            }
          >
            <TextInput
              id="description"
              name="description"
              aria-label="Description"
              label="Description"
              data-test="issue-description"
              required
              value={description}
              onChange={(_e, val: string) => {
                setDescription(val);
                if (!touched.description) {
                  setTouched({ ...touched, description: true });
                }
              }}
            />
            {touched.description && description.length < 1 && (
              <FormHelperText>
                <HelperText>
                  <HelperTextItem variant="error">Required*</HelperTextItem>
                </HelperText>
              </FormHelperText>
            )}
          </FormGroup>
          {isAdditionalInfo && (
            <Checkbox
              id="additionalInfo"
              aria-label="get system info"
              label="Include system information (os, architecture, etc)"
              isChecked={additionalInfo}
              onChange={() => setAdditionalInfo(!additionalInfo)}
            />
          )}
        </div>
        <PanelFooter className="feedback-modal__panel-footer">
          <Button
            variant="primary"
            type={ButtonType.submit}
            isDisabled={title.length < 1 || description.length < 1}
          >
            Preview on Github
          </Button>
          <Button variant="secondary" onClick={onBack}>
            Back
          </Button>
          <Button variant="link" onClick={onClose}>
            Cancel
          </Button>
        </PanelFooter>
      </Form>
    </>
  );
};

export default BugRFESection;
