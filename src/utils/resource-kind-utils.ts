import { ComponentModel } from '~/models/component';
import { ComponentGroupModel } from '~/models/component-group';

type ResourceRef = { kind?: string };

/** Match an explicit Component kind, ignoring case. */
export const isComponent = ({ kind }: ResourceRef): boolean =>
  kind?.toLowerCase() === ComponentModel.kind.toLowerCase();

/** Match an explicit ComponentGroup kind, ignoring case. */
export const isComponentGroup = ({ kind }: ResourceRef): boolean =>
  kind?.toLowerCase() === ComponentGroupModel.kind.toLowerCase();
