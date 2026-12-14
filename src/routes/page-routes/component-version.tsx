import { COMPONENT_VERSION_DETAILS_PATH } from '@routes/paths';
import { RouteErrorBoundry } from '@routes/RouteErrorBoundary';
import { RouterParams } from '@routes/utils';
import { lazyActivityTabV2 } from '~/components/ActivityTabV2/lazyActivityTabV2';
import {
  ComponentVersionDetailsViewLayout,
  componentVersionDetailsViewLoader,
} from '~/components/ComponentVersion';
import ComponentVersionDetailsTab from '~/components/ComponentVersion/tabs/ComponentVersionDetailsTab';

const componentVersionRoutes = [
  {
    path: COMPONENT_VERSION_DETAILS_PATH.path,
    errorElement: <RouteErrorBoundry />,
    loader: componentVersionDetailsViewLoader,
    element: <ComponentVersionDetailsViewLayout />,
    children: [
      {
        index: true,
        element: <ComponentVersionDetailsTab />,
      },
      {
        path: `activity/:${RouterParams.activityTab}`,
        lazy: lazyActivityTabV2,
      },
      {
        path: 'activity',
        lazy: lazyActivityTabV2,
      },
    ],
  },
];

export default componentVersionRoutes;
