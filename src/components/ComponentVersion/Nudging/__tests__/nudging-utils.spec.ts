import { ComponentKind, NudgeConfigKind } from '~/types';
import { mockNudgeConfig } from '../__data__/mock-nudge-config';
import {
  getIncomingNudges,
  getNudgeMode,
  getOutgoingNudges,
  getStaleReferencesMessage,
  isNudgeRelationshipStale,
  parseMissingNudgeSides,
} from '../nudging-utils';

const staleMessage =
  "NudgeConfig references non-existent Component(s) in namespace \"test-ns\"; missing 'from' component(s): app4; missing 'to' component(s): app2";

const nudgeConfigWithStatus = (message: string): NudgeConfigKind => ({
  ...mockNudgeConfig,
  status: {
    conditions: [
      {
        type: 'StaleReferences',
        status: 'True',
        reason: 'StaleReferences',
        message,
      },
    ],
  },
});

const componentsNamed = (names: string[]): ComponentKind[] =>
  names.map((name) => ({ metadata: { name, namespace: 'test-ns' } }) as ComponentKind);

describe('getStaleReferencesMessage', () => {
  it('returns the condition message that lists missing components', () => {
    const config = nudgeConfigWithStatus(staleMessage);
    expect(getStaleReferencesMessage(config)).toBe(staleMessage);
  });

  it('ignores conditions without missing-component wording', () => {
    const config = nudgeConfigWithStatus('All referenced components exist in namespace');
    expect(getStaleReferencesMessage(config)).toBeUndefined();
  });

  it('returns undefined when NudgeConfig is null', () => {
    expect(getStaleReferencesMessage(null)).toBeUndefined();
  });
});

describe('parseMissingNudgeSides', () => {
  it('splits from and to segments from the status message', () => {
    expect(parseMissingNudgeSides(staleMessage, 'test-ns')).toEqual({
      from: ['app4'],
      to: ['app2'],
    });
  });

  it('returns empty sides when the message is missing', () => {
    expect(parseMissingNudgeSides(undefined, 'test-ns')).toEqual({ from: [], to: [] });
  });

  it('ignores names when the message namespace does not match', () => {
    expect(parseMissingNudgeSides(staleMessage, 'other-ns')).toEqual({ from: [], to: [] });
  });

  it('parses a to-only segment when from has no missing entries', () => {
    const toOnly =
      'NudgeConfig references non-existent Component(s) in namespace "test-ns"; missing \'to\' component(s): app2';
    expect(parseMissingNudgeSides(toOnly, 'test-ns')).toEqual({ from: [], to: ['app2'] });
  });

  it('deduplicates repeated names in a segment', () => {
    const duplicate =
      'NudgeConfig references non-existent Component(s) in namespace "test-ns"; missing \'to\' component(s): app2, app2';
    expect(parseMissingNudgeSides(duplicate, 'test-ns')).toEqual({ from: [], to: ['app2'] });
  });
});

describe('isNudgeRelationshipStale', () => {
  const nudge = { from: 'app1', to: 'app2' };

  it('is false when both ends exist in the loaded component list', () => {
    expect(
      isNudgeRelationshipStale(nudge, componentsNamed(['app1', 'app2', 'app3']), undefined),
    ).toBe(false);
  });

  it('is true when the target is missing from the loaded component list', () => {
    expect(isNudgeRelationshipStale(nudge, componentsNamed(['app1']), undefined)).toBe(true);
  });

  it('is true when the source is missing from the loaded component list', () => {
    expect(isNudgeRelationshipStale(nudge, componentsNamed(['app2']), undefined)).toBe(true);
  });

  it('prefers the loaded list over a stale status message', () => {
    const missing = parseMissingNudgeSides(staleMessage, 'test-ns');
    expect(isNudgeRelationshipStale(nudge, componentsNamed(['app1', 'app2']), missing)).toBe(false);
  });

  it('uses the status message when the component list is not available', () => {
    const missing = parseMissingNudgeSides(staleMessage, 'test-ns');
    expect(isNudgeRelationshipStale(nudge, undefined, missing)).toBe(true);
  });

  it('marks only rows whose to side appears in the parsed message', () => {
    const missing = { from: ['app4'], to: ['app2'] };
    expect(isNudgeRelationshipStale({ from: 'app1', to: 'app3' }, undefined, missing)).toBe(false);
  });
});

describe('getOutgoingNudges', () => {
  it('filters entries where from matches the component', () => {
    expect(getOutgoingNudges(mockNudgeConfig, 'app1')).toEqual([{ from: 'app1', to: 'app2' }]);
  });

  it('returns an empty array when nothing matches', () => {
    expect(getOutgoingNudges(mockNudgeConfig, 'unknown-component')).toEqual([]);
  });

  it('returns an empty array for a null NudgeConfig', () => {
    expect(getOutgoingNudges(null, 'app1')).toEqual([]);
  });
});

describe('getIncomingNudges', () => {
  it('filters entries where to matches the component', () => {
    expect(getIncomingNudges(mockNudgeConfig, 'app2')).toEqual([{ from: 'app1', to: 'app2' }]);
  });

  it('returns an empty array for a null NudgeConfig', () => {
    expect(getIncomingNudges(null, 'app2')).toEqual([]);
  });
});

describe('getNudgeMode', () => {
  it('returns the explicit mode when set', () => {
    expect(getNudgeMode({ from: 'a', to: 'b', mode: 'validated' })).toBe('validated');
  });

  it('defaults to immediate when mode is omitted', () => {
    expect(getNudgeMode({ from: 'a', to: 'b' })).toBe('immediate');
  });
});
