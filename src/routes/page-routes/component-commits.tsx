import type { LoaderFunction } from 'react-router-dom';
import { COMPONENT_COMMIT_DETAILS_PATH } from '@routes/paths';
import { RouteErrorBoundry } from '@routes/RouteErrorBoundary';
import {
  CommitDetailsView,
  CommitOverviewTab,
  CommitsPipelineRunTab,
} from '~/components/CommitsList/CommitDetails';
import { componentDetailsViewLoader } from '~/components/ComponentsPage/ComponentDetails';
import { ensureFeatureFlagOnLoader } from '~/feature-flags/utils';

const componentCommitDetailsLoader: LoaderFunction = (args) => {
  ensureFeatureFlagOnLoader('component-model');
  return componentDetailsViewLoader(args);
};

const componentCommitsRoutes = [
  {
    path: COMPONENT_COMMIT_DETAILS_PATH.path,
    errorElement: <RouteErrorBoundry />,
    loader: componentCommitDetailsLoader,
    element: <CommitDetailsView />,
    children: [
      {
        index: true,
        element: <CommitOverviewTab />,
      },
      {
        path: 'pipelineruns',
        element: <CommitsPipelineRunTab />,
      },
    ],
  },
];

export default componentCommitsRoutes;
