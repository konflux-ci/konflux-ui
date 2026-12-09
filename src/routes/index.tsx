import { createBrowserRouter, type LoaderFunctionArgs } from 'react-router-dom';
import { wrapCreateBrowserRouter } from '@sentry/react';
import { TourAutoTrigger, TourProvider, TourRenderer } from '~/shared/components/GuidedTours';
import { ToastProvider } from '~/shared/components/toast';
import { AppRoot } from '../AppRoot/AppRoot';
import { GithubRedirect, githubRedirectLoader } from '../components/GithubRedirect';
import { ModalProvider } from '../components/modal/ModalProvider';
import { Overview } from '../components/Overview/Overview';
import { HttpError } from '../k8s/error';
import ErrorEmptyState from '../shared/components/empty-state/ErrorEmptyState';
import { namespaceLoader, NamespaceProvider } from '../shared/providers/Namespace';
import applicationRoutes from './page-routes/application';
import commitRoutes from './page-routes/commit';
import componentCommitsRoutes from './page-routes/component-commits';
import componentGroupRoutes from './page-routes/component-group';
import componentVersionRoutes from './page-routes/component-version';
import componentRoutes from './page-routes/components';
import componentsPageRoutes from './page-routes/components-page';
import integrationTestRoutes from './page-routes/integration-test';
import issuesRoutes from './page-routes/issues';
import dependencyUpdatesScheduleRoutes from './page-routes/mintmaker-schedule';
import workspaceRoutes from './page-routes/namespace';
import pipelineRoutes from './page-routes/pipeline';
import { pipelineRunsPageRoutes } from './page-routes/pipeline-runs-page';
import releaseRoutes from './page-routes/release';
import releaseMonitorRoutes from './page-routes/release-monitor';
import releaseServiceRoutes from './page-routes/release-service';
import secretRoutes from './page-routes/secrets';
import snapshotRoutes from './page-routes/snapshots';
import taskRunRoutes from './page-routes/taskrun';
import userAccessRoutes from './page-routes/user-access';
import { RouteErrorBoundry } from './RouteErrorBoundary';
import { GithubRedirectRouteParams } from './utils';
import { withRoutePatterns } from './with-route-patterns';

const sentryCreateBrowserRouter = wrapCreateBrowserRouter(createBrowserRouter);

const routes = [
  {
    path: '/',
    loader: async (params: LoaderFunctionArgs) => {
      return await namespaceLoader(params);
    },
    errorElement: <RouteErrorBoundry />,
    element: (
      <NamespaceProvider>
        <ToastProvider>
          <ModalProvider>
            <TourProvider>
              <AppRoot />
              <TourRenderer />
              <TourAutoTrigger />
            </TourProvider>
          </ModalProvider>
        </ToastProvider>
      </NamespaceProvider>
    ),
    children: [
      {
        index: true,
        element: <Overview />,
      },
      ...workspaceRoutes,
      ...releaseMonitorRoutes,
      ...applicationRoutes,
      ...componentRoutes,
      ...componentsPageRoutes,
      ...componentCommitsRoutes,
      ...componentVersionRoutes,
      ...releaseRoutes,
      ...releaseServiceRoutes,
      ...secretRoutes,
      ...issuesRoutes,
      ...integrationTestRoutes,
      ...snapshotRoutes,
      ...commitRoutes,
      ...pipelineRoutes,
      ...taskRunRoutes,
      ...userAccessRoutes,
      ...pipelineRunsPageRoutes,
      ...componentGroupRoutes,
      ...dependencyUpdatesScheduleRoutes,
      // '/ns/:ns',
      //   '/ns/:ns/pipelinerun/:pipelineRun',
      //   '/ns/:ns/pipelinerun/:pipelineRun/logs',
      //   '/ns/:ns/pipelinerun/:pipelineRun/logs/:task',
      /* Github Redirects */
      {
        path: `/ns/:${GithubRedirectRouteParams.ns}/pipelinerun?/:${GithubRedirectRouteParams.pipelineRunName}?/logs?/:${GithubRedirectRouteParams.taskName}?`,
        element: <GithubRedirect />,
        loader: githubRedirectLoader,
        errorElement: <RouteErrorBoundry />,
      },
    ],
  },
  {
    path: '*',
    element: <ErrorEmptyState httpError={HttpError.fromCode(404)} />,
  },
];

export const router = sentryCreateBrowserRouter(withRoutePatterns(routes));
