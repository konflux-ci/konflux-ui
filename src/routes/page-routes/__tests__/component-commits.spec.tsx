import {
  CommitDetailsView,
  CommitOverviewTab,
  CommitsPipelineRunTab,
} from '~/components/CommitsList/CommitDetails';
import { componentDetailsViewLoader } from '~/components/ComponentsPage/ComponentDetails';
import { ensureFeatureFlagOnLoader } from '~/feature-flags/utils';
import { COMPONENT_COMMIT_DETAILS_PATH } from '~/routes/paths';
import { RouteErrorBoundry } from '~/routes/RouteErrorBoundary';
import componentCommitsRoutes from '../component-commits';

jest.mock('~/routes/RouteErrorBoundary', () => ({
  RouteErrorBoundry: () => <div data-test="error-boundary">Error Boundary</div>,
}));

jest.mock('~/feature-flags/utils', () => ({
  ...jest.requireActual('~/feature-flags/utils'),
  ensureFeatureFlagOnLoader: jest.fn(),
}));

jest.mock('~/components/ComponentsPage/ComponentDetails', () => ({
  ...jest.requireActual('~/components/ComponentsPage/ComponentDetails'),
  componentDetailsViewLoader: jest.fn(() => ({ data: 'component-data' })),
}));

jest.mock('~/components/CommitsList/CommitDetails', () => ({
  CommitDetailsView: () => <div data-test="commit-details-view">Commit Details</div>,
  CommitOverviewTab: () => <div data-test="commit-overview-tab">Overview</div>,
  CommitsPipelineRunTab: () => <div data-test="commit-pipeline-runs-tab">Pipeline Runs</div>,
}));

describe('component commits routes', () => {
  it('lazy loads the component-scoped commit details route', async () => {
    expect(componentCommitsRoutes).toHaveLength(1);

    const [detailsRoute] = componentCommitsRoutes;
    expect(detailsRoute.path).toBe(COMPONENT_COMMIT_DETAILS_PATH.path);
    expect(detailsRoute.errorElement).toEqual(<RouteErrorBoundry />);
    await expect(detailsRoute.lazy()).resolves.toEqual({ Component: CommitDetailsView });
  });

  it('lazy loads the index and pipeline runs child routes', async () => {
    const [detailsRoute] = componentCommitsRoutes;
    const [indexRoute, pipelineRunsRoute] = detailsRoute.children;

    expect(indexRoute.index).toBe(true);
    await expect(indexRoute.lazy()).resolves.toEqual({ Component: CommitOverviewTab });
    expect(pipelineRunsRoute.path).toBe('pipelineruns');
    await expect(pipelineRunsRoute.lazy()).resolves.toEqual({
      Component: CommitsPipelineRunTab,
    });
  });

  it('gates the route on the component-model feature flag and forwards loader args', () => {
    const [detailsRoute] = componentCommitsRoutes;
    const args = {
      request: new Request('https://localhost'),
      params: { workspaceName: 'test-ns' },
    };

    void detailsRoute.loader(args);

    expect(ensureFeatureFlagOnLoader).toHaveBeenCalledWith('component-model');
    expect(componentDetailsViewLoader).toHaveBeenCalledWith(args);
  });
});
