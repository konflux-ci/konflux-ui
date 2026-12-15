import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAllComponentsV2 } from '~/hooks/useComponentsV2';
import { useNudgeConfig } from '~/hooks/useNudgeConfig';
import { ComponentKind, NudgeConfigKind } from '~/types';
import { renderWithQueryClientAndRouter, mockUseNamespaceHook } from '~/unit-test-utils';
import { setupVirtualizerMock } from '~/unit-test-utils/mock-virtualizer';
import { mockNudgeConfig } from '../__data__/mock-nudge-config';
import NudgingSection from '../NudgingSection';

jest.mock('~/hooks/useNudgeConfig');
jest.mock('~/hooks/useComponentsV2', () => ({
  useAllComponentsV2: jest.fn(),
}));
jest.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: jest.fn(),
}));

const useNudgeConfigMock = useNudgeConfig as jest.Mock;
const useAllComponentsV2Mock = useAllComponentsV2 as jest.Mock;

const component = {
  metadata: { name: 'app1', namespace: 'test-ns' },
} as ComponentKind;

const componentsNamed = (names: string[]): ComponentKind[] =>
  names.map((name) => ({ metadata: { name, namespace: 'test-ns' } }) as ComponentKind);

const nudgeConfigWithStaleStatus = (): NudgeConfigKind => ({
  ...mockNudgeConfig,
  status: {
    conditions: [
      {
        type: 'StaleReferences',
        status: 'True',
        reason: 'StaleReferences',
        message:
          'NudgeConfig references non-existent Component(s) in namespace "test-ns"; missing \'to\' component(s): app2',
      },
    ],
  },
});

mockUseNamespaceHook('test-ns');
setupVirtualizerMock();

describe('NudgingSection (outgoing)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAllComponentsV2Mock.mockReturnValue([
      componentsNamed(['app1', 'app2', 'app3', 'app4']),
      true,
      undefined,
    ]);
  });

  it('renders a row per outgoing nudge, defaulting an omitted mode to immediate', () => {
    useNudgeConfigMock.mockReturnValue([mockNudgeConfig, true, undefined]);
    renderWithQueryClientAndRouter(<NudgingSection component={component} direction="outgoing" />);

    expect(screen.getByText('app2')).toBeInTheDocument();
    expect(screen.getByText('immediate')).toBeInTheDocument();
    expect(screen.getByText('Nudges (1)')).toBeInTheDocument();
    expect(screen.getByText('-')).toBeInTheDocument();
    expect(screen.getByTestId('nudging-mode')).toHaveClass('pf-m-filled');
    expect(screen.getByTestId('nudging-mode')).not.toHaveClass('pf-m-blue');
  });

  it('links the nudged component name to its details page', () => {
    useNudgeConfigMock.mockReturnValue([mockNudgeConfig, true, undefined]);
    renderWithQueryClientAndRouter(<NudgingSection component={component} direction="outgoing" />);

    expect(screen.getByRole('link', { name: 'app2' })).toHaveAttribute(
      'href',
      '/ns/test-ns/components/app2',
    );
  });

  it('renders an explicit mode as-is', () => {
    const uiComponent = { metadata: { name: 'app2', namespace: 'test-ns' } } as ComponentKind;
    useNudgeConfigMock.mockReturnValue([mockNudgeConfig, true, undefined]);
    renderWithQueryClientAndRouter(<NudgingSection component={uiComponent} direction="outgoing" />);

    expect(screen.getByText('app3')).toBeInTheDocument();
    expect(screen.getByText('validated')).toBeInTheDocument();
    expect(screen.getByTestId('nudging-mode')).toHaveClass('pf-m-blue');
  });

  it('renders the gating group when present', () => {
    const configWithGatingGroup = {
      ...mockNudgeConfig,
      spec: {
        nudges: [{ from: 'app1', to: 'app2', gatingGroup: 'builds' }],
      },
    };
    useNudgeConfigMock.mockReturnValue([configWithGatingGroup, true, undefined]);
    renderWithQueryClientAndRouter(<NudgingSection component={component} direction="outgoing" />);

    expect(screen.getByTestId('nudging-gating-group')).toHaveTextContent('builds');
  });

  it('renders the placeholder empty state when there are no matching entries', () => {
    const otherComponent = { metadata: { name: 'no-nudges-here' } } as ComponentKind;
    useNudgeConfigMock.mockReturnValue([mockNudgeConfig, true, undefined]);
    renderWithQueryClientAndRouter(
      <NudgingSection component={otherComponent} direction="outgoing" />,
    );

    expect(screen.getByTestId('nudges-section-empty-state')).toBeInTheDocument();
  });

  it('renders the placeholder empty state when NudgeConfig is entirely absent', () => {
    useNudgeConfigMock.mockReturnValue([null, true, undefined]);
    renderWithQueryClientAndRouter(<NudgingSection component={component} direction="outgoing" />);

    expect(screen.getByTestId('nudges-section-empty-state')).toBeInTheDocument();
  });

  it('handles a component without a metadata name', () => {
    useNudgeConfigMock.mockReturnValue([mockNudgeConfig, true, undefined]);
    renderWithQueryClientAndRouter(
      <NudgingSection component={{ metadata: {} } as ComponentKind} direction="outgoing" />,
    );

    expect(screen.getByText('Nudges (0)')).toBeInTheDocument();
    expect(screen.getByTestId('nudges-section-empty-state')).toBeInTheDocument();
  });

  it('surfaces a non-404 error instead of the table', () => {
    useNudgeConfigMock.mockReturnValue([null, true, { code: 403 }]);
    renderWithQueryClientAndRouter(<NudgingSection component={component} direction="outgoing" />);

    expect(screen.getByText('Unable to load outgoing nudges')).toBeInTheDocument();
    expect(screen.getByText('Nudges')).toBeInTheDocument();
    expect(screen.queryByTestId('nudging-table')).not.toBeInTheDocument();
  });

  it('is collapsible', async () => {
    const user = userEvent.setup();
    useNudgeConfigMock.mockReturnValue([mockNudgeConfig, true, undefined]);
    renderWithQueryClientAndRouter(<NudgingSection component={component} direction="outgoing" />);

    expect(screen.getByText('app2')).toBeVisible();
    await user.click(
      screen.getByTestId('nudges-section-toggle').querySelector('button') as HTMLElement,
    );
    expect(screen.getByText('app2')).not.toBeVisible();
  });

  it('renders no add/remove/edit controls (read-only)', () => {
    useNudgeConfigMock.mockReturnValue([mockNudgeConfig, true, undefined]);
    renderWithQueryClientAndRouter(<NudgingSection component={component} direction="outgoing" />);

    expect(screen.queryByRole('button', { name: /add/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
  });

  it('shows Active when both ends exist in the loaded component list', () => {
    useNudgeConfigMock.mockReturnValue([mockNudgeConfig, true, undefined]);
    renderWithQueryClientAndRouter(<NudgingSection component={component} direction="outgoing" />);

    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByTestId('nudging-status-check-icon')).toBeInTheDocument();
    expect(screen.queryByTestId('nudging-status-warning-icon')).not.toBeInTheDocument();
  });

  it('shows Stale with a tooltip on the warning icon when the target is missing from the list', () => {
    useNudgeConfigMock.mockReturnValue([mockNudgeConfig, true, undefined]);
    useAllComponentsV2Mock.mockReturnValue([componentsNamed(['app1']), true, undefined]);
    renderWithQueryClientAndRouter(<NudgingSection component={component} direction="outgoing" />);

    expect(screen.getByText('Stale')).toBeInTheDocument();
    expect(screen.getByTestId('nudging-status-warning-icon')).toBeInTheDocument();
    expect(screen.getByLabelText('app2 is a stale reference')).toBeInTheDocument();
  });

  it('shows Active from the loaded list even when the status message lists the target as missing', () => {
    useNudgeConfigMock.mockReturnValue([nudgeConfigWithStaleStatus(), true, undefined]);
    useAllComponentsV2Mock.mockReturnValue([
      componentsNamed(['app1', 'app2', 'app3', 'app4']),
      true,
      undefined,
    ]);
    renderWithQueryClientAndRouter(<NudgingSection component={component} direction="outgoing" />);

    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('shows Stale from the status message when the component list has not loaded', () => {
    useNudgeConfigMock.mockReturnValue([nudgeConfigWithStaleStatus(), true, undefined]);
    useAllComponentsV2Mock.mockReturnValue([[], false, undefined]);
    renderWithQueryClientAndRouter(<NudgingSection component={component} direction="outgoing" />);

    expect(screen.getByText('Stale')).toBeInTheDocument();
    expect(screen.getByLabelText('app2 is a stale reference')).toBeInTheDocument();
  });
});

describe('NudgingSection (incoming)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAllComponentsV2Mock.mockReturnValue([
      componentsNamed(['app1', 'app2', 'app3', 'app4']),
      true,
      undefined,
    ]);
  });

  it('renders a row per incoming nudge', () => {
    useNudgeConfigMock.mockReturnValue([mockNudgeConfig, true, undefined]);
    renderWithQueryClientAndRouter(<NudgingSection component={component} direction="incoming" />);

    expect(screen.getByText('app4')).toBeInTheDocument();
    expect(screen.getByText('Nudged by (1)')).toBeInTheDocument();
  });
});
