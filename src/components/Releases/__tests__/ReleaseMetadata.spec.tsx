import { render, screen } from '@testing-library/react';
import { ReleaseKind } from '~/types';
import { mockUseNamespaceHook } from '~/unit-test-utils/mock-namespace';
import { mockReleases } from '../__data__/mock-release-data';
import ReleaseMetadata from '../ReleaseMetadata';

mockUseNamespaceHook('my-ns');

const renderMetadata = (release: ReleaseKind) =>
  render(
    <ReleaseMetadata
      release={release}
      namespace="my-ns"
      component={<span>test-component</span>}
      snapshot={<span>test-snapshot</span>}
    />,
  );

const withStatus = (status: ReleaseKind['status']): ReleaseKind =>
  ({ ...mockReleases[0], status }) as ReleaseKind;

const durationText = () => screen.getByText('Duration').closest('div')?.textContent;

describe('ReleaseMetadata duration', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows the elapsed time for a completed release', () => {
    renderMetadata(mockReleases[0]);
    expect(screen.getByText('10 seconds')).toBeVisible();
  });

  it('shows a dash when the release has no startTime', () => {
    renderMetadata(withStatus({ target: 'test-target' }));
    expect(durationText()).toBe('Duration-');
    expect(screen.queryByText('less than a second')).not.toBeInTheDocument();
  });

  it('shows a dash when the release has no status', () => {
    renderMetadata(withStatus(undefined));
    expect(durationText()).toBe('Duration-');
    expect(screen.queryByText('less than a second')).not.toBeInTheDocument();
  });

  it('still shows "less than a second" for a release that finished instantly', () => {
    renderMetadata(
      withStatus({
        startTime: '2023-01-01T10:30:00Z',
        completionTime: '2023-01-01T10:30:00Z',
      }),
    );
    expect(screen.getByText('less than a second')).toBeVisible();
  });

  it('shows a live duration for a running release without completionTime', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2023-01-01T10:32:00Z'));
    renderMetadata(withStatus({ startTime: '2023-01-01T10:30:00Z' }));
    expect(screen.getByText('2 minutes')).toBeVisible();
  });
});
