import { mockNudgeConfig } from '../__data__/mock-nudge-config';
import { getIncomingNudges, getNudgeMode, getOutgoingNudges } from '../nudging-utils';

describe('getOutgoingNudges', () => {
  it('filters entries where from matches the component', () => {
    expect(getOutgoingNudges(mockNudgeConfig, 'app1', 'stable')).toEqual([
      {
        from: { component: 'app1', version: 'stable' },
        to: { component: 'app2', version: 'stable' },
      },
      {
        from: { component: 'app1', version: 'stable' },
        to: { component: 'app2', version: 'next' },
      },
    ]);
  });

  it('returns an empty array when nothing matches', () => {
    expect(getOutgoingNudges(mockNudgeConfig, 'unknown-component', 'stable')).toEqual([]);
  });

  it('filters entries by the source version', () => {
    expect(getOutgoingNudges(mockNudgeConfig, 'app1', 'next')).toEqual([]);
  });

  it('returns an empty array for a null NudgeConfig', () => {
    expect(getOutgoingNudges(null, 'app1', 'stable')).toEqual([]);
  });
});

describe('getIncomingNudges', () => {
  it('filters entries where to matches the component', () => {
    expect(getIncomingNudges(mockNudgeConfig, 'app2', 'stable')).toEqual([
      {
        from: { component: 'app1', version: 'stable' },
        to: { component: 'app2', version: 'stable' },
      },
    ]);
  });

  it('filters entries by the destination version', () => {
    expect(getIncomingNudges(mockNudgeConfig, 'app2', 'next')).toEqual([
      {
        from: { component: 'app1', version: 'stable' },
        to: { component: 'app2', version: 'next' },
      },
    ]);
  });

  it('returns an empty array for a null NudgeConfig', () => {
    expect(getIncomingNudges(null, 'app2', 'stable')).toEqual([]);
  });
});

describe('getNudgeMode', () => {
  it('returns the explicit mode when set', () => {
    expect(
      getNudgeMode({
        from: { component: 'a', version: 'v1' },
        to: { component: 'b', version: 'v1' },
        mode: 'validated',
      }),
    ).toBe('validated');
  });

  it('defaults to immediate when mode is omitted', () => {
    expect(
      getNudgeMode({
        from: { component: 'a', version: 'v1' },
        to: { component: 'b', version: 'v1' },
      }),
    ).toBe('immediate');
  });
});
