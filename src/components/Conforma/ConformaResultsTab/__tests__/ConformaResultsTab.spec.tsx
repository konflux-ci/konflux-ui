import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { POLICY_EXCEPTION_RULE_CODES } from '~/components/Conforma/policy-exception-utils';
import { POLICY_EXCEPTION_FILTER_KEY } from '~/components/Conforma/usePolicyExceptionFilter';
import type { ApplicationConformaResults, ConformaResultRow } from '~/types/conforma';
import { CONFORMA_RESULT_STATUS } from '~/types/conforma';
import { setupVirtualizerMock } from '~/unit-test-utils';
import { routerRenderer } from '~/unit-test-utils/mock-react-router';
import { ConformaResultsTab } from '../ConformaResultsTab';
import { useApplicationConformaResults } from '../useApplicationConformaResults';
import '@testing-library/jest-dom';

jest.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: jest.fn(),
}));

jest.mock('../useApplicationConformaResults', () => ({
  useApplicationConformaResults: jest.fn(),
}));

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useParams: () => ({
    applicationName: 'test-app',
  }),
}));

const mockUseApplicationConformaResults = useApplicationConformaResults as jest.Mock;

const SETTLING_STATUS_FINALIZING = 'Finalizing Conforma results.';
const SETTLING_STATUS_COMPLETE = 'Conforma results finalized.';
const SETTLING_COMPLETE_ANNOUNCEMENT_MS = 2000;

const createMockRow = (overrides: Partial<ConformaResultRow> = {}): ConformaResultRow => ({
  title: 'Test rule',
  description: 'A test rule description',
  status: CONFORMA_RESULT_STATUS.violations,
  component: 'test-component',
  msg: 'Test message',
  images: [],
  ...overrides,
});

const noOpRefresh = {
  lastFetchedAt: 0,
  isRefreshing: false,
  onRefresh: jest.fn(),
};

const emptyResults: ApplicationConformaResults = {
  componentStatuses: [],
  allResults: [],
  totalComponents: 0,
  totalFailed: 0,
  loaded: true,
  settling: false,
  error: undefined,
  refresh: noOpRefresh,
};

const archDupeResults: ApplicationConformaResults = {
  componentStatuses: [
    {
      componentName: 'api-gateway',
      status: 'fail',
      violationCount: 3,
      warningCount: 0,
      successCount: 0,
    },
  ],
  allResults: [
    createMockRow({
      title: 'CVE rule',
      component: 'api-gateway',
      msg: 'CVE-2024-001 found',
      status: CONFORMA_RESULT_STATUS.violations,
      images: ['quay.io/test/img@sha256:aaa'],
    }),
    createMockRow({
      title: 'CVE rule',
      component: 'api-gateway',
      msg: 'CVE-2024-001 found',
      status: CONFORMA_RESULT_STATUS.violations,
      images: ['quay.io/test/img@sha256:bbb'],
    }),
    createMockRow({
      title: 'CVE rule',
      component: 'api-gateway',
      msg: 'CVE-2024-001 found',
      status: CONFORMA_RESULT_STATUS.violations,
      images: ['quay.io/test/img@sha256:ccc'],
    }),
  ],
  totalComponents: 1,
  totalFailed: 1,
  loaded: true,
  settling: false,
  error: undefined,
  refresh: noOpRefresh,
};

const populatedResults: ApplicationConformaResults = {
  componentStatuses: [
    {
      componentName: 'api-gateway',
      status: 'fail',
      violationCount: 2,
      warningCount: 1,
      successCount: 3,
    },
    {
      componentName: 'auth-service',
      status: 'pass',
      violationCount: 0,
      warningCount: 0,
      successCount: 5,
    },
  ],
  allResults: [
    createMockRow({
      title: 'Missing CVE scan',
      component: 'api-gateway',
      status: CONFORMA_RESULT_STATUS.violations,
    }),
    createMockRow({
      title: 'Missing CVE scan',
      component: 'api-gateway',
      status: CONFORMA_RESULT_STATUS.violations,
    }),
    createMockRow({
      title: 'Deprecated API',
      component: 'api-gateway',
      status: CONFORMA_RESULT_STATUS.warnings,
    }),
    createMockRow({
      title: 'Base image allowed',
      component: 'auth-service',
      status: CONFORMA_RESULT_STATUS.successes,
    }),
  ],
  totalComponents: 2,
  totalFailed: 1,
  loaded: true,
  settling: false,
  error: undefined,
  refresh: noOpRefresh,
};

describe('ConformaResultsTab', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setupVirtualizerMock();
    // FilterContext syncs to the URL, which jsdom keeps between tests in this
    // file; reset it so applied filters do not leak from one test to the next.
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows a spinner when data is loading', () => {
    mockUseApplicationConformaResults.mockReturnValue({
      ...emptyResults,
      loaded: false,
    });

    routerRenderer(<ConformaResultsTab />);

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('shows an error message when there is a fatal error', () => {
    mockUseApplicationConformaResults.mockReturnValue({
      ...emptyResults,
      loaded: true,
      error: new Error('fetch failed'),
    });

    routerRenderer(<ConformaResultsTab />);

    expect(screen.getByText('Unable to load Conforma results')).toBeInTheDocument();
  });

  it('shows inline warning and still renders results when partial log fetch fails', () => {
    mockUseApplicationConformaResults.mockReturnValue({
      ...populatedResults,
      partialLogError: new Error('network error'),
    });

    routerRenderer(<ConformaResultsTab />);

    expect(screen.getByTestId('conforma-partial-log-error')).toBeInTheDocument();
    expect(screen.getByText('Some Conforma results could not be loaded')).toBeInTheDocument();
    expect(screen.getByText('network error')).toBeInTheDocument();
    expect(screen.getByTestId('conforma-grouped-table')).toBeInTheDocument();
    expect(screen.queryByText('Unable to load Conforma results')).not.toBeInTheDocument();
  });

  it('shows empty state when allResults is empty', () => {
    mockUseApplicationConformaResults.mockReturnValue(emptyResults);

    routerRenderer(<ConformaResultsTab />);

    expect(
      screen.getByText('No Conforma results available for this application.'),
    ).toBeInTheDocument();
  });

  it('renders summary bar and grouped table when results are populated', () => {
    mockUseApplicationConformaResults.mockReturnValue(populatedResults);

    routerRenderer(<ConformaResultsTab />);

    expect(screen.getByTestId('conforma-summary-bar')).toBeInTheDocument();
    expect(screen.getByTestId('conforma-results-toolbar')).toBeInTheDocument();
    expect(screen.getByTestId('conforma-grouped-table')).toBeInTheDocument();
  });

  it('renders the page title and description', () => {
    mockUseApplicationConformaResults.mockReturnValue(populatedResults);

    routerRenderer(<ConformaResultsTab />);

    expect(screen.getByText('Conforma results summary')).toBeInTheDocument();
    expect(
      screen.getByText(/Conforma is a set of tools for verifying the provenance/),
    ).toBeInTheDocument();
  });

  it('shows group rows matching the grouped data', () => {
    mockUseApplicationConformaResults.mockReturnValue(populatedResults);

    routerRenderer(<ConformaResultsTab />);

    expect(screen.getAllByText('Missing CVE scan').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Deprecated API').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Base image allowed').length).toBeGreaterThanOrEqual(1);
  });

  it('expands and collapses groups via Expand all / Collapse all', () => {
    mockUseApplicationConformaResults.mockReturnValue(populatedResults);

    routerRenderer(<ConformaResultsTab />);

    // Expand all — detail rows become visible
    fireEvent.click(screen.getByTestId('conforma-expand-all'));
    expect(screen.getAllByText('api-gateway').length).toBeGreaterThanOrEqual(1);

    // Collapse all — detail rows should no longer be visible (S3 assertion)
    fireEvent.click(screen.getByTestId('conforma-collapse-all'));
    // After collapsing, the detail sub-table rows are hidden. The only remaining
    // 'api-gateway' occurrences would be in the toolbar or summary, not in
    // expanded row content. We verify the grouped table still exists (collapsed).
    expect(screen.getByTestId('conforma-grouped-table')).toBeInTheDocument();
    expect(screen.queryAllByText('Test message').length).toBe(0);
  });

  it('toggles individual group expansion', () => {
    mockUseApplicationConformaResults.mockReturnValue(populatedResults);

    routerRenderer(<ConformaResultsTab />);

    // Click the first group expand button
    const toggleButtons = screen.getAllByRole('button', { name: /details/i });
    fireEvent.click(toggleButtons[0]);

    // After expanding, detail row content becomes visible
    expect(screen.getAllByText('api-gateway').length).toBeGreaterThanOrEqual(1);

    // Collapse it again
    fireEvent.click(toggleButtons[0]);
    // After collapse, detail sub-table content is hidden (S3 assertion)
    expect(screen.queryAllByText('Test message').length).toBe(0);
  });

  it('renders "Show multi-arch duplicates" switch unchecked by default (duplicates collapsed)', () => {
    mockUseApplicationConformaResults.mockReturnValue(archDupeResults);

    routerRenderer(<ConformaResultsTab />);

    expect(screen.getByRole('switch', { name: /show multi-arch duplicates/i })).not.toBeChecked();
  });

  it('collapses arch-duplicate rows by default and shows image name with variant count', () => {
    mockUseApplicationConformaResults.mockReturnValue(archDupeResults);

    routerRenderer(<ConformaResultsTab />);

    // Expand the single collapsed group
    const toggleButtons = screen.getAllByRole('button', { name: /details/i });
    fireEvent.click(toggleButtons[0]);

    expect(screen.getByText('quay.io/test/img')).toBeInTheDocument();
    expect(screen.getByText('3 arch variants')).toBeInTheDocument();
  });

  it('shows raw violation count in summary bar even when duplicates are collapsed', () => {
    mockUseApplicationConformaResults.mockReturnValue(archDupeResults);

    const { container } = routerRenderer(<ConformaResultsTab />);

    const resultsSection = container.querySelector('[data-test="conforma-summary-results"]');
    expect(resultsSection).toHaveTextContent('3');
    expect(resultsSection).toHaveTextContent('violations');
  });

  it('hides the raw-count qualifier once "Show multi-arch duplicates" is enabled', () => {
    mockUseApplicationConformaResults.mockReturnValue(archDupeResults);

    routerRenderer(<ConformaResultsTab />);

    fireEvent.click(screen.getByRole('switch', { name: /show multi-arch duplicates/i }));

    // Once duplicates are shown individually, the displayed count already
    // matches the raw count, so the qualifier is no longer needed.
    expect(screen.queryByText(/incl\. multi-arch/i)).not.toBeInTheDocument();
  });

  it('shows all raw rows after enabling the show duplicates switch', () => {
    mockUseApplicationConformaResults.mockReturnValue(archDupeResults);

    routerRenderer(<ConformaResultsTab />);

    // Turn on the show duplicates switch
    fireEvent.click(screen.getByRole('switch', { name: /show multi-arch duplicates/i }));

    // Expand the group — now all 3 raw rows are visible
    const toggleButtons = screen.getAllByRole('button', { name: /details/i });
    fireEvent.click(toggleButtons[0]);

    expect(screen.queryByText(/affects.*images/i)).not.toBeInTheDocument();
    // All 3 image digests appear individually
    expect(screen.getByText(/sha256:aaa/)).toBeInTheDocument();
    expect(screen.getByText(/sha256:bbb/)).toBeInTheDocument();
    expect(screen.getByText(/sha256:ccc/)).toBeInTheDocument();
  });

  it('shows an inline settling spinner and status when loaded but still settling', () => {
    mockUseApplicationConformaResults.mockReturnValue({
      ...populatedResults,
      settling: true,
    });

    routerRenderer(<ConformaResultsTab />);

    expect(screen.getByText(SETTLING_STATUS_FINALIZING)).toBeInTheDocument();
    expect(screen.getByTestId('conforma-results-settling-spinner')).toBeInTheDocument();
    expect(screen.getByTestId('conforma-results-settling-status')).toBeInTheDocument();

    const liveRegion = screen.getByTestId('conforma-results-settling-live-region');
    expect(liveRegion).toHaveAttribute('aria-live', 'polite');
    expect(liveRegion).toHaveAttribute('aria-atomic', 'true');
  });

  it('does not show settling UI when settling is false and never started', () => {
    mockUseApplicationConformaResults.mockReturnValue(populatedResults);

    routerRenderer(<ConformaResultsTab />);

    expect(screen.queryByText(SETTLING_STATUS_FINALIZING)).not.toBeInTheDocument();
    expect(screen.queryByText(SETTLING_STATUS_COMPLETE)).not.toBeInTheDocument();
    expect(screen.queryByTestId('conforma-results-settling-spinner')).not.toBeInTheDocument();
  });

  it('shows a completion message in the live region when settling finishes', () => {
    mockUseApplicationConformaResults.mockReturnValue({
      ...populatedResults,
      settling: true,
    });

    const { rerender } = routerRenderer(<ConformaResultsTab />);

    expect(screen.getByText(SETTLING_STATUS_FINALIZING)).toBeInTheDocument();

    mockUseApplicationConformaResults.mockReturnValue({
      ...populatedResults,
      settling: false,
    });
    rerender(<ConformaResultsTab />);

    expect(screen.queryByText(SETTLING_STATUS_FINALIZING)).not.toBeInTheDocument();
    expect(screen.queryByTestId('conforma-results-settling-spinner')).not.toBeInTheDocument();
    expect(screen.getByText(SETTLING_STATUS_COMPLETE)).toBeInTheDocument();
    expect(screen.getByTestId('conforma-results-settled-status')).toBeInTheDocument();
    expect(screen.getByTestId('conforma-results-settling-live-region')).toBeInTheDocument();
  });

  it('auto-clears the completion message after the announcement timeout', () => {
    jest.useFakeTimers();
    mockUseApplicationConformaResults.mockReturnValue({
      ...populatedResults,
      settling: true,
    });

    const { rerender } = routerRenderer(<ConformaResultsTab />);

    mockUseApplicationConformaResults.mockReturnValue({
      ...populatedResults,
      settling: false,
    });
    rerender(<ConformaResultsTab />);

    expect(screen.getByText(SETTLING_STATUS_COMPLETE)).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(SETTLING_COMPLETE_ANNOUNCEMENT_MS);
    });

    expect(screen.queryByText(SETTLING_STATUS_COMPLETE)).not.toBeInTheDocument();
  });

  it('does not let a stale auto-clear timer from a prior "complete" phase override a new settling cycle', () => {
    jest.useFakeTimers();

    // Step 1: settling starts -> announcement becomes 'finalizing'.
    mockUseApplicationConformaResults.mockReturnValue({
      ...populatedResults,
      settling: true,
    });
    const { rerender } = routerRenderer(<ConformaResultsTab />);

    expect(screen.getByText(SETTLING_STATUS_FINALIZING)).toBeInTheDocument();

    // Step 2: settling finishes -> announcement becomes 'complete' and the
    // 2-second auto-clear timer is scheduled.
    mockUseApplicationConformaResults.mockReturnValue({
      ...populatedResults,
      settling: false,
    });
    rerender(<ConformaResultsTab />);

    expect(screen.getByText(SETTLING_STATUS_COMPLETE)).toBeInTheDocument();

    // Step 3: advance partway through the 2-second window (well before it fires).
    act(() => {
      jest.advanceTimersByTime(500);
    });

    // Step 4: a new refresh/fill-in cycle starts before the old timer fires.
    mockUseApplicationConformaResults.mockReturnValue({
      ...populatedResults,
      settling: true,
    });
    rerender(<ConformaResultsTab />);

    expect(screen.getByText(SETTLING_STATUS_FINALIZING)).toBeInTheDocument();
    expect(screen.getByTestId('conforma-results-settling-spinner')).toBeInTheDocument();
    expect(screen.queryByText(SETTLING_STATUS_COMPLETE)).not.toBeInTheDocument();

    // Step 5: advance well past the moment the original (step 2) timer would
    // have fired (500ms + 2000ms+ = well beyond the original 2000ms mark).
    act(() => {
      jest.advanceTimersByTime(SETTLING_COMPLETE_ANNOUNCEMENT_MS);
    });

    // Step 6: the stale timer must not have reverted the announcement to
    // 'idle'. The UI should still correctly show the finalizing state.
    expect(screen.getByText(SETTLING_STATUS_FINALIZING)).toBeInTheDocument();
    expect(screen.getByTestId('conforma-results-settling-spinner')).toBeInTheDocument();
    expect(screen.queryByText(SETTLING_STATUS_COMPLETE)).not.toBeInTheDocument();
  });

  it('does not show empty state when loaded and settling with empty results', () => {
    mockUseApplicationConformaResults.mockReturnValue({
      ...emptyResults,
      settling: true,
    });

    routerRenderer(<ConformaResultsTab />);

    expect(
      screen.queryByText('No Conforma results available for this application.'),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('No results match the current filters.')).not.toBeInTheDocument();
    expect(screen.getByTestId('conforma-results-settling-spinner')).toBeInTheDocument();
  });

  it('sets aria-busy on summary wrapper while settling', () => {
    mockUseApplicationConformaResults.mockReturnValue({
      ...populatedResults,
      settling: true,
    });

    routerRenderer(<ConformaResultsTab />);

    const summaryWrapper = screen.getByTestId('conforma-results-summary-wrapper');
    expect(summaryWrapper).toHaveAttribute('aria-busy', 'true');
  });

  it('shows "no results match" when filters exclude all results', () => {
    jest.useFakeTimers();
    mockUseApplicationConformaResults.mockReturnValue(populatedResults);

    routerRenderer(<ConformaResultsTab />);

    // S4: Use getByRole('textbox') instead of PF internal class selectors
    const searchInput = screen.getByRole('textbox');
    fireEvent.change(searchInput, { target: { value: 'zzz-no-match-zzz' } });

    // Advance the debounce timer used by BaseTextFilterToolbar
    act(() => {
      jest.advanceTimersByTime(700);
    });

    expect(screen.getByText('No results match the current filters.')).toBeInTheDocument();

    jest.useRealTimers();
  });

  describe('Show policy exceptions toggle', () => {
    const exceptionRow = createMockRow({
      title: 'CVE exception',
      status: CONFORMA_RESULT_STATUS.warnings,
      code: 'volatile_config.expiring_rule',
      component: 'test-component',
    });
    const plainWarningRow = createMockRow({
      title: 'Deprecated API usage',
      status: CONFORMA_RESULT_STATUS.warnings,
      code: 'tasks.deprecated_api',
      component: 'test-component',
    });
    const violationRow = createMockRow({
      title: 'Missing CVE scan results',
      status: CONFORMA_RESULT_STATUS.violations,
      code: 'cve.missing_cve_scan_results',
      component: 'test-component',
    });

    const mixedResults: ApplicationConformaResults = {
      ...emptyResults,
      componentStatuses: [
        {
          componentName: 'test-component',
          status: 'fail',
          violationCount: 1,
          warningCount: 2,
          successCount: 0,
        },
      ],
      allResults: [violationRow, plainWarningRow, exceptionRow],
      totalComponents: 1,
      totalFailed: 1,
    };

    beforeEach(() => {
      mockUseApplicationConformaResults.mockReturnValue(mixedResults);
    });

    it('renders the switch unchecked by default', () => {
      routerRenderer(<ConformaResultsTab />);

      expect(screen.getByRole('switch', { name: /show policy exceptions/i })).not.toBeChecked();
    });

    // Groups are keyed by rule code, so the table rows read as codes. Only the
    // volatile_config codes can also appear in toolbar labels, and the
    // assertions below rely on the other codes being table-only.
    const tableText = () => document.body.textContent ?? '';

    const policyExceptionParam = () =>
      new URLSearchParams(window.location.search).get(POLICY_EXCEPTION_FILTER_KEY);

    /**
     * The label group collapses past three labels, so reveal the rest before
     * asserting on the full set.
     */
    const expandRuleCodeLabels = () => {
      const more = screen.queryByRole('button', { name: /\d+ more/ });
      if (more) fireEvent.click(more);
    };

    it('narrows the table to warnings from policy exception rules', () => {
      routerRenderer(<ConformaResultsTab />);

      expect(tableText()).toContain('cve.missing_cve_scan_results');
      expect(tableText()).toContain('tasks.deprecated_api');
      expect(tableText()).toContain('volatile_config.expiring_rule');

      fireEvent.click(screen.getByRole('switch', { name: /show policy exceptions/i }));

      expect(tableText()).toContain('volatile_config.expiring_rule');
      expect(tableText()).not.toContain('cve.missing_cve_scan_results');
      expect(tableText()).not.toContain('tasks.deprecated_api');
    });

    it('keeps the policy filter active as results arrive and partial loading settles', async () => {
      const user = userEvent.setup();
      mockUseApplicationConformaResults.mockReturnValue({
        ...mixedResults,
        settling: true,
        allResults: [plainWarningRow],
      });
      const { rerender } = routerRenderer(<ConformaResultsTab />);
      await user.click(screen.getByRole('switch', { name: /show policy exceptions/i }));
      expect(screen.queryByText('No results match the current filters.')).not.toBeInTheDocument();

      mockUseApplicationConformaResults.mockReturnValue({
        ...mixedResults,
        partialLogError: new Error('One component failed'),
      });
      rerender(<ConformaResultsTab />);
      expect(screen.getByRole('switch', { name: /show policy exceptions/i })).toBeChecked();
      expect(screen.getByTestId('conforma-grouped-table')).toHaveTextContent(exceptionRow.code);
      expect(screen.getByTestId('conforma-grouped-table')).not.toHaveTextContent(
        plainWarningRow.code,
      );
      expect(screen.getByTestId('conforma-grouped-table')).not.toHaveTextContent(violationRow.code);
      expect(screen.queryByLabelText('Updating summary')).not.toBeInTheDocument();
      expect(screen.getByTestId('conforma-partial-log-error')).toBeInTheDocument();
    });

    it('attaches the Warning status label and a label for every policy exception rule', () => {
      routerRenderer(<ConformaResultsTab />);

      fireEvent.click(screen.getByRole('switch', { name: /show policy exceptions/i }));

      screen.getByRole('button', { name: `Close ${CONFORMA_RESULT_STATUS.warnings}` });
      expandRuleCodeLabels();
      POLICY_EXCEPTION_RULE_CODES.forEach((code) => {
        screen.getByRole('button', { name: `Close ${code}` });
      });
    });

    it('turns on and labels every rule even when the table has no matching rows', () => {
      mockUseApplicationConformaResults.mockReturnValue({
        ...mixedResults,
        // Only rules that are not policy exceptions.
        allResults: [violationRow, plainWarningRow],
      });
      routerRenderer(<ConformaResultsTab />);

      fireEvent.click(screen.getByRole('switch', { name: /show policy exceptions/i }));

      expect(screen.getByRole('switch', { name: /show policy exceptions/i })).toBeChecked();
      expandRuleCodeLabels();
      POLICY_EXCEPTION_RULE_CODES.forEach((code) => {
        screen.getByRole('button', { name: `Close ${code}` });
      });
      expect(screen.getByText('No results match the current filters.')).toBeInTheDocument();
    });

    it('restores every rule when switched back off', () => {
      routerRenderer(<ConformaResultsTab />);

      const toggle = screen.getByRole('switch', { name: /show policy exceptions/i });
      fireEvent.click(toggle);
      expect(tableText()).not.toContain('cve.missing_cve_scan_results');

      fireEvent.click(toggle);
      expect(tableText()).toContain('cve.missing_cve_scan_results');
    });

    it('stays on while at least one rule label remains', () => {
      routerRenderer(<ConformaResultsTab />);

      fireEvent.click(screen.getByRole('switch', { name: /show policy exceptions/i }));
      fireEvent.click(screen.getByRole('button', { name: 'Close volatile_config.expiring_rule' }));

      expect(screen.getByRole('switch', { name: /show policy exceptions/i })).toBeChecked();
      expect(JSON.parse(policyExceptionParam())).not.toContain('volatile_config.expiring_rule');
    });

    it('switches the toggle off when the last rule label is removed', () => {
      routerRenderer(<ConformaResultsTab />);

      fireEvent.click(screen.getByRole('switch', { name: /show policy exceptions/i }));
      POLICY_EXCEPTION_RULE_CODES.forEach((code) => {
        expandRuleCodeLabels();
        fireEvent.click(screen.getByRole('button', { name: `Close ${code}` }));
      });

      expect(screen.getByRole('switch', { name: /show policy exceptions/i })).not.toBeChecked();
      expect(tableText()).toContain('cve.missing_cve_scan_results');
    });

    it('writes every policy exception rule code and the Warning status to the URL', () => {
      routerRenderer(<ConformaResultsTab />);

      fireEvent.click(screen.getByRole('switch', { name: /show policy exceptions/i }));

      expect(JSON.parse(policyExceptionParam())).toEqual([...POLICY_EXCEPTION_RULE_CODES]);
      expect(JSON.parse(new URLSearchParams(window.location.search).get('status'))).toEqual([
        CONFORMA_RESULT_STATUS.warnings,
      ]);
    });

    it('clears the rule codes from the URL when switched off', () => {
      routerRenderer(<ConformaResultsTab />);

      const toggle = screen.getByRole('switch', { name: /show policy exceptions/i });
      fireEvent.click(toggle);
      fireEvent.click(toggle);

      expect(policyExceptionParam()).toBeNull();
    });

    it('restores the narrowed table from the URL on load', () => {
      window.history.replaceState(
        {},
        '',
        `/?${POLICY_EXCEPTION_FILTER_KEY}=${encodeURIComponent(
          JSON.stringify(['volatile_config.expiring_rule']),
        )}`,
      );

      routerRenderer(<ConformaResultsTab />);

      expect(screen.getByRole('switch', { name: /show policy exceptions/i })).toBeChecked();
      expect(tableText()).toContain('volatile_config.expiring_rule');
      expect(tableText()).not.toContain('cve.missing_cve_scan_results');
    });

    it('leaves the summary bar counts untouched', () => {
      const { container } = routerRenderer(<ConformaResultsTab />);

      fireEvent.click(screen.getByRole('switch', { name: /show policy exceptions/i }));

      const resultsSection = container.querySelector('[data-test="conforma-summary-results"]');
      expect(resultsSection).toHaveTextContent('1 violations');
      expect(resultsSection).toHaveTextContent('2 warnings');
    });

    it('counts only the policy exception rules in the Upcoming changes section', () => {
      const { container } = routerRenderer(<ConformaResultsTab />);

      // Two warnings in total, but only one of them is a policy change.
      expect(container.querySelector('[data-test="conforma-summary-results"]')).toHaveTextContent(
        '2 warnings',
      );
      expect(
        container.querySelector('[data-test="conforma-summary-upcoming-changes"]'),
      ).toHaveTextContent('1 policy changes');
    });
  });
});
