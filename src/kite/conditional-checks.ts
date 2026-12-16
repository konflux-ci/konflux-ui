import { createConditionsHook } from '~/feature-flags/hooks';
import { ensureConditionIsOn } from '~/feature-flags/utils';
import { commonFetch } from '~/k8s';
import { KITE_FETCH_TIMEOUT_MS, PLUGIN_KITE } from './const';

export const checkIfKiteServiceIsEnabled = async () => {
  try {
    const response = await commonFetch(
      '/api/v1/health/',
      { pathPrefix: PLUGIN_KITE },
      KITE_FETCH_TIMEOUT_MS,
    );
    return response.ok;
  } catch {
    return false;
  }
};

export const useIsKiteServiceEnabled = createConditionsHook(['isKiteServiceEnabled']);

export const isKiteServiceEnabled = ensureConditionIsOn(['isKiteServiceEnabled']);
