import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

type PortalProps = {
  children: ReactNode;
  container?: Element;
};

export const Portal = ({ children, container = document.body }: PortalProps) =>
  createPortal(children, container);
