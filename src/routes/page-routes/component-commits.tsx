import type { LoaderFunction } from 'react-router-dom';
import { COMPONENT_COMMIT_DETAILS_PATH } from '@routes/paths';
import { RouteErrorBoundry } from '@routes/RouteErrorBoundary';
import { componentDetailsViewLoader } from '~/components/ComponentsPage/ComponentDetails';
import { ensureFeatureFlagOnLoader } from '~/feature-flags/utils';

const componentCommitDetailsLoader: LoaderFunction = (args) => {
  ensureFeatureFlagOnLoader('component-model');
  return componentDetailsViewLoader(args);
};

const importCommitDetails = () =>
  import(
    '~/components/CommitsList/CommitDetails' /* webpackChunkName: "component-commit-details" */
  );

const componentCommitsRoutes = [
  {
    path: COMPONENT_COMMIT_DETAILS_PATH.path,
    errorElement: <RouteErrorBoundry />,
    loader: componentCommitDetailsLoader,
    async lazy() {
      const { CommitDetailsView } = await importCommitDetails();
      return { Component: CommitDetailsView };
    },
    children: [
      {
        index: true,
        async lazy() {
          const { CommitOverviewTab } = await importCommitDetails();
          return { Component: CommitOverviewTab };
        },
      },
      {
        path: 'pipelineruns',
        async lazy() {
          const { CommitsPipelineRunTab } = await importCommitDetails();
          return { Component: CommitsPipelineRunTab };
        },
      },
    ],
  },
];

export default componentCommitsRoutes;
