import type { MetadataBinding, MetadataLocation, MetadataStyle } from '~/consts/metadata-style';

/** Preference order for a transition read: the new key wins when both exist. */
export const STYLES: MetadataStyle[] = ['konflux', 'legacy'];

export const LOCATION_TO_METADATA_FIELD: Record<MetadataLocation, 'labels' | 'annotations'> = {
  label: 'labels',
  annotation: 'annotations',
};

/** The subset of a K8s resource every semantic metadata reader works against. */
type MetadataHolder = {
  metadata?: {
    labels?: Record<string, string>;
    annotations?: Record<string, string>;
  };
};

/** Reads one binding's value off a resource, or `undefined` when absent. */
export const readMetadataBinding = <T extends MetadataHolder>(
  resource: T | undefined,
  binding: MetadataBinding,
): string | undefined =>
  resource?.metadata?.[LOCATION_TO_METADATA_FIELD[binding.location]]?.[binding.key];
