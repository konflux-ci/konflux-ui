import * as React from 'react';
import { useParams } from 'react-router-dom';
import ComponentNudgesDependencies from '~/components/ComponentRelation/details-page/ComponentNudgesDependencies';
import { DetailsSection } from '~/components/DetailsPage';
import { LEARN_MORE_ABOUT_LOGIN_IMAGE_REPO } from '~/consts/documentation';
import { useComponent } from '~/hooks/useComponents';
import { RouterParams } from '~/routes/utils';
import ExternalLink from '~/shared/components/links/ExternalLink';
import { useNamespace } from '~/shared/providers/Namespace';
import ComponentBuildSettings from './ComponentBuildSettings';
import ComponentDetails from './ComponentDetails';
import ComponentLatestBuild from './ComponentLatestBuild';
import ComponentRegistryLogin from './ComponentRegistryLogin';

const ComponentDetailsTab: React.FC = () => {
  const namespace = useNamespace();
  const { componentName } = useParams<RouterParams>();
  const [component] = useComponent(namespace, componentName, true);

  return (
    <div className="component-details">
      <DetailsSection title="Component details">
        <ComponentDetails component={component} />
      </DetailsSection>
      <DetailsSection
        title="Latest build"
        description="All information is based on the latest successful build of this component."
      >
        <ComponentLatestBuild component={component} />
      </DetailsSection>
      <DetailsSection
        title="Build settings"
        description={<span>Define how to build images from this component.</span>}
      >
        <ComponentBuildSettings component={component} />
        <ComponentNudgesDependencies component={component} />
      </DetailsSection>
      <DetailsSection
        title="Registry Login Information"
        description={
          <>
            Use this information for accessing the registry for build images.{' '}
            <ExternalLink href={LEARN_MORE_ABOUT_LOGIN_IMAGE_REPO}>More info</ExternalLink>
          </>
        }
      >
        <ComponentRegistryLogin />
      </DetailsSection>
    </div>
  );
};

export default ComponentDetailsTab;
