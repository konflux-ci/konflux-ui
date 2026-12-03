import * as React from 'react';
import type { ChatbotDisplayMode } from '@patternfly/chatbot/dist/dynamic/Chatbot';
import Chatbot from '@patternfly/chatbot/dist/dynamic/Chatbot';

type AIChatPanelProps = {
  isVisible: boolean;
  displayMode: ChatbotDisplayMode;
  children: React.ReactNode;
};

export const AIChatPanel: React.FC<AIChatPanelProps> = ({ isVisible, displayMode, children }) => (
  <Chatbot displayMode={displayMode} isVisible={isVisible}>
    {children}
  </Chatbot>
);
