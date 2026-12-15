import * as React from 'react';
import type { ConditionKey } from './conditions';
import { type FlagKey } from './flags';
import { FeatureFlagsStore } from './store';
import { getAllConditionsKeysFromFlags } from './utils';

export const useIsOnFeatureFlag = (key: FlagKey): boolean => {
  return React.useSyncExternalStore(
    (cb) => FeatureFlagsStore.subscribe(cb),
    () => FeatureFlagsStore.isOn(key),
  );
};

export const useFeatureFlags = (): [
  Record<FlagKey, boolean>,
  (key: FlagKey, value: boolean) => void,
] => {
  const set = React.useCallback((key: FlagKey, value: boolean) => {
    FeatureFlagsStore.set(key, value);
  }, []);
  const flags = React.useSyncExternalStore(
    (cb) => FeatureFlagsStore.subscribe(cb),
    () => FeatureFlagsStore.state,
  );
  return [flags, set];
};

type IfFeatureProps = {
  flag: FlagKey;
  children: React.ReactNode;
  fallback?: React.ReactNode;
};
export const IfFeature: React.FC<IfFeatureProps> = ({ flag, children, fallback }) => {
  const isOn = useIsOnFeatureFlag(flag);
  return <>{isOn ? children : fallback ?? null}</>;
};

export const createConditionsHook = (
  keys: ConditionKey[],
): (() => Record<(typeof keys)[number], boolean>) => {
  return () => {
    // Stay false until the live check finishes so a stale persisted `true`
    // cannot enable optional-backend fetches while that backend is hung.
    const [ready, setReady] = React.useState(false);

    React.useEffect(() => {
      let cancelled = false;
      void FeatureFlagsStore.ensureConditions(keys).finally(() => {
        if (!cancelled) {
          setReady(true);
        }
      });
      return () => {
        cancelled = true;
      };
    }, []);

    const conditions = React.useSyncExternalStore(
      (cb) => FeatureFlagsStore.subscribe(cb),
      () => FeatureFlagsStore.conditions,
    );

    return keys.reduce(
      (acc, key) => {
        acc[key] = ready && (conditions[key] ?? false);
        return acc;
      },
      {} as Record<(typeof keys)[number], boolean>,
    );
  };
};

export const useAllFlagsConditions = createConditionsHook(getAllConditionsKeysFromFlags());
