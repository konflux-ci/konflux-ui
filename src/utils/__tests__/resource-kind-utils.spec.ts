import { isComponent, isComponentGroup } from '../resource-kind-utils';

describe('resource kind predicates', () => {
  it.each(['Component', 'component', 'COMPONENT', 'CoMpOnEnT'])(
    'recognizes %s only as a component',
    (kind) => {
      expect(isComponent({ kind })).toBe(true);
      expect(isComponentGroup({ kind })).toBe(false);
    },
  );

  it.each(['ComponentGroup', 'componentgroup', 'COMPONENTGROUP', 'ComponentGROUP'])(
    'recognizes %s only as a component group',
    (kind) => {
      expect(isComponentGroup({ kind })).toBe(true);
      expect(isComponent({ kind })).toBe(false);
    },
  );

  it.each([{}, { kind: '' }, { kind: 'ComponentDetectionQuery' }, { kind: 'ComponentGroups' }])(
    'does not infer a kind for %j',
    (resource) => {
      expect(isComponent(resource)).toBe(false);
      expect(isComponentGroup(resource)).toBe(false);
    },
  );
});
