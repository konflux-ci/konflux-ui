import * as React from 'react';
import { PipelineRunLabel } from '~/consts/pipelinerun';
import { useImageProxy } from '~/hooks/useImageProxy';
import { useImageRepository } from '~/hooks/useImageRepository';
import { useIsImageControllerEnabled } from '~/image-controller/conditional-checks';
import { PipelineRunKind } from '~/types';
import { ImageRepositoryVisibility } from '~/types/image-repository';
import { getImageUrlForVisibility } from '~/utils/component-utils';
import {
  getPipelineRunStatusResultForName,
  getPipelineRunStatusResults,
} from '~/utils/pipeline-utils';
import { getPipelineRunMetadata, MetadataStyle } from '~/utils/pipelinerun-metadata';

const addProxyUrlParamValue = <T extends { name: string; value: string | string[] }>(
  items: T[] | undefined | null,
  paramName: string,
  visibility: ImageRepositoryVisibility,
  proxyHost: string | null | undefined,
): T[] | null | undefined => {
  if (!items || visibility !== ImageRepositoryVisibility.private) {
    return items;
  }
  return items.flatMap((r) => {
    if (r.name !== paramName || typeof r.value !== 'string') {
      return r;
    }
    const proxyUrl = getImageUrlForVisibility(r.value, visibility, proxyHost ?? null);
    if (proxyUrl == null || proxyUrl === r.value) {
      return [r];
    }
    return [r, { ...r, name: `${paramName} (via access proxy)`, value: proxyUrl }];
  });
};

/**
 * Resolves a PipelineRun's status results, spec params, and build image URL,
 * swapping private-image references for the access-proxy URL when the
 * component's image repository is private.
 *
 * @param pipelineRun - the run to read results, params, and the component
 * binding from.
 * @param namespace - the namespace to look up the component's image
 * repository in.
 * @param style - which Component model binding to read the component name
 * from (`getPipelineRunMetadata`'s style param): pass the view's own style
 * for a model-scoped page; omit it for a transition read (konflux preferred,
 * legacy fallback) on a view shared across both models.
 * @returns `{ results, params, imageUrl }` — the run's status results and
 * spec params (private-image references patched to the access-proxy URL
 * when applicable), and the build image URL for display.
 */
export const usePipelineRunImageData = (
  pipelineRun: PipelineRunKind,
  namespace: string,
  style?: MetadataStyle,
) => {
  const { isImageControllerEnabled } = useIsImageControllerEnabled();
  const componentName = getPipelineRunMetadata(pipelineRun, 'component', style);
  const [urlInfo, imageProxyLoaded, proxyError] = useImageProxy();
  const [imageRepository, imageRepoLoaded, imageRepoError] = useImageRepository(
    namespace,
    componentName,
    null,
    false,
  );

  const results = getPipelineRunStatusResults(pipelineRun);
  const patchedResultsForProxy = React.useMemo(
    () =>
      isImageControllerEnabled &&
      imageProxyLoaded &&
      imageRepoLoaded &&
      !!imageRepository?.spec?.image?.visibility
        ? addProxyUrlParamValue(
            results,
            'IMAGE_URL',
            imageRepository.spec.image.visibility,
            urlInfo?.hostname,
          )
        : results,
    [
      isImageControllerEnabled,
      imageProxyLoaded,
      imageRepoLoaded,
      imageRepository?.spec.image?.visibility,
      results,
      urlInfo?.hostname,
    ],
  );
  const specParams = pipelineRun?.spec?.params;
  const patchedSpecParamsForProxy = React.useMemo(
    () =>
      isImageControllerEnabled &&
      imageProxyLoaded &&
      imageRepoLoaded &&
      !!imageRepository?.spec?.image?.visibility
        ? addProxyUrlParamValue(
            specParams,
            'output-image',
            imageRepository.spec.image.visibility,
            urlInfo?.hostname,
          )
        : specParams,
    [
      isImageControllerEnabled,
      imageProxyLoaded,
      imageRepoLoaded,
      imageRepository?.spec.image?.visibility,
      specParams,
      urlInfo?.hostname,
    ],
  );

  const buildImage =
    pipelineRun?.metadata?.annotations?.[PipelineRunLabel.BUILD_IMAGE_ANNOTATION] ||
    getPipelineRunStatusResultForName(`IMAGE_URL`, pipelineRun)?.value;

  const displayImageUrl = isImageControllerEnabled
    ? getImageUrlForVisibility(
        buildImage,
        imageRepository?.spec?.image?.visibility ?? null,
        proxyError || imageRepoError || !urlInfo ? null : urlInfo.hostname,
      )
    : (buildImage ?? null);

  return React.useMemo(
    () => ({
      results: patchedResultsForProxy,
      params: patchedSpecParamsForProxy,
      imageUrl: displayImageUrl,
    }),
    [patchedResultsForProxy, patchedSpecParamsForProxy, displayImageUrl],
  );
};
