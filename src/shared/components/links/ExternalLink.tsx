import * as React from 'react';
import { ButtonProps, ButtonVariant } from '@patternfly/react-core';
import { ExternalLinkAltIcon } from '@patternfly/react-icons/dist/esm/icons/external-link-alt-icon';
import { css } from '@patternfly/react-styles';
import AnalyticsButton from '../../../components/AnalyticsButton/AnalyticsButton';
import { AnalyticsButtonProperties } from '../../../utils/analytics';
import './ExternalLink.scss';

type ExternalLinkProps = {
  href: string;
  text?: React.ReactNode;
  ariaLabel?: string;
  additionalClassName?: string;
  dataTestID?: string;
  stopPropagation?: boolean;
  style?: React.CSSProperties;
  hideIcon?: boolean;
  variant?: ButtonProps['variant'];
  icon?: ButtonProps['icon'];
  isInline?: boolean;
  onClick?: ButtonProps['onClick'];
  analytics?: AnalyticsButtonProperties;
  isHighlightable?: boolean;
};

const ExternalLink: React.FC<React.PropsWithChildren<ExternalLinkProps>> = ({
  children,
  href,
  text,
  ariaLabel,
  additionalClassName = '',
  dataTestID,
  stopPropagation,
  style,
  hideIcon,
  variant = ButtonVariant.link,
  isInline = true,
  icon,
  onClick,
  isHighlightable,
}) => (
  <AnalyticsButton
    component="a"
    style={style}
    className={css(additionalClassName, isHighlightable && 'highlightable-link')}
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    aria-label={ariaLabel}
    data-test={dataTestID}
    isInline={isInline}
    variant={variant}
    icon={icon}
    onClick={(e) => {
      if (stopPropagation) {
        e.stopPropagation();
      }
      onClick?.(e);
    }}
  >
    {children || text}
    {!hideIcon ? <ExternalLinkAltIcon className="external-link__icon" /> : null}
  </AnalyticsButton>
);

export default ExternalLink;
