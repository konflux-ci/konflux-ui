import { defaultsDeep } from 'lodash-es';
import { HttpError, K8sStatusError, TimeoutError } from './error';
import { isK8sStatus } from './k8s-utils';
import { applyOverrides } from './object';

type ResponseJsonError = {
  message: string;
  error: string;
  details?: { causes: { message?: string; field?: string }[] };
};

type ResourceUpdateArgs = [url: string, data: unknown, ...args: FetchOptionArgs];

type ResourceDeleteArgs = [url: string, data?: unknown, ...args: FetchOptionArgs];

const validateStatus = async (response: Response) => {
  if (response.ok) {
    return response;
  }

  if (response.status === 401) {
    throw new HttpError('Invalid token', response.status, response);
  }

  const contentType = response.headers.get('content-type');
  if (!contentType || contentType.indexOf('json') === -1) {
    throw new HttpError(response.statusText, response.status, response);
  }
  const json: ResponseJsonError = await response.json();
  if (response.status === 403) {
    throw new HttpError(
      json.message || 'Access denied due to cluster policy.',
      response.status,
      response,
      json,
    );
  }

  const cause = json.details?.causes?.[0];
  let reason;
  if (cause) {
    reason = `Error "${cause.message}" for field "${cause.field}".`;
  }
  if (!reason) {
    reason = json.message;
  }
  if (!reason) {
    reason = json.error;
  }
  if (!reason) {
    reason = response.statusText;
  }

  throw new HttpError(reason as string, response.status, response, json);
};

export const applyDefaults = <TObject>(obj: TObject, defaults: unknown): TObject =>
  defaultsDeep({}, obj, defaults);

export type K8sRequestInit = RequestInit & {
  wsPrefix?: string;
  pathPrefix?: string;
  /** Sub-resource path appended after the resource name (e.g. 'pendingworkloads'). */
  pathSuffix?: string;
};

const basicFetch = async (url: string, requestInit: RequestInit = {}): Promise<Response> => {
  try {
    return validateStatus(
      await fetch(url, applyDefaults<RequestInit>(requestInit, { method: 'GET' })),
    );
  } catch (e) {
    return Promise.reject(e);
  }
};

export type FetchOptionArgs = [
  requestInit?: K8sRequestInit,
  timeout?: number,
  isK8sApiRequest?: boolean,
];

type ResourceReadArgs = [url: string, ...args: FetchOptionArgs];

const defaultTimeout = 60_000;

/** Keep timeout and caller abort linked for the full response lifetime (including body). */
const combineAbortSignals = (
  timeoutSignal: AbortSignal,
  callerSignal?: AbortSignal | null,
): AbortSignal => {
  if (!callerSignal) {
    return timeoutSignal;
  }

  const combined = new AbortController();
  const abortCombined = () => {
    if (!combined.signal.aborted) {
      combined.abort();
    }
  };
  if (timeoutSignal.aborted || callerSignal.aborted) {
    abortCombined();
    return combined.signal;
  }
  timeoutSignal.addEventListener('abort', abortCombined);
  callerSignal.addEventListener('abort', abortCombined);
  return combined.signal;
};

const toTimeoutOrRethrow = (
  error: unknown,
  url: string,
  timeout: number,
  timeoutController: AbortController,
  callerSignal?: AbortSignal | null,
): never => {
  if (timeoutController.signal.aborted && !callerSignal?.aborted) {
    throw new TimeoutError(url, timeout);
  }
  throw error;
};

export const commonFetch = async (
  ...[apiUrl, requestInit = {}, timeout = defaultTimeout]: ResourceReadArgs
): Promise<Response> => {
  const { pathPrefix, ...cleanRequestInit } = requestInit;

  const url = pathPrefix
    ? `/api/k8s/${pathPrefix}${apiUrl}`
    : `/api/k8s${apiUrl}`;

  if (timeout <= 0) {
    return basicFetch(url, applyDefaults(cleanRequestInit, { method: 'GET' }));
  }

  // Abort the in-flight request on timeout so hung optional backends (e.g. kite)
  // cannot hold proxy connections until worker_connections are exhausted.
  // Compose with the caller signal so cancellation still works during body reads
  // after response headers arrive.
  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => timeoutController.abort(), timeout);
  const callerSignal = cleanRequestInit.signal;
  const signal = combineAbortSignals(timeoutController.signal, callerSignal);

  try {
    return await basicFetch(
      url,
      applyDefaults({ ...cleanRequestInit, signal }, { method: 'GET' }),
    );
  } catch (error) {
    return toTimeoutOrRethrow(error, url, timeout, timeoutController, callerSignal);
  } finally {
    clearTimeout(timeoutId);
  }
};

const fetchTextWithDeadline = async (
  url: string,
  requestInit: K8sRequestInit,
  timeout: number,
): Promise<string> => {
  if (timeout <= 0) {
    const response = await commonFetch(url, requestInit, 0);
    return (await response.text()) ?? '';
  }

  // Keep one deadline across headers and body so a stalled response body cannot
  // hang Issues (or other callers) after HTTP 200 headers arrive.
  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => timeoutController.abort(), timeout);
  const callerSignal = requestInit.signal;
  const signal = combineAbortSignals(timeoutController.signal, callerSignal);

  try {
    const response = await commonFetch(url, { ...requestInit, signal }, 0);
    return (await response.text()) ?? '';
  } catch (error) {
    return toTimeoutOrRethrow(error, url, timeout, timeoutController, callerSignal);
  } finally {
    clearTimeout(timeoutId);
  }
};

export const commonFetchText = async (
  ...[url, requestInit = {}, timeout = defaultTimeout]: ResourceReadArgs
): Promise<string> =>
  fetchTextWithDeadline(
    url,
    applyDefaults(requestInit, { headers: { Accept: 'application/json' } }),
    timeout,
  );

export const commonFetchJSON = async <TResult>(
  ...[url, requestInit = {}, timeout = defaultTimeout, isK8sAPIRequest = false]: ResourceReadArgs
): Promise<TResult> => {
  const responseText = await fetchTextWithDeadline(
    url,
    applyDefaults(requestInit, { headers: { Accept: 'application/json' } }),
    timeout,
  );
  const data = JSON.parse(responseText) as TResult;

  if (isK8sAPIRequest && isK8sStatus(data) && data.status !== 'Success') {
    throw new K8sStatusError(data);
  }

  return data;
};

const commonFetchJSONWithBody = <TResult>(
  url: string,
  data: unknown,
  ...[requestInit = {}, timeout = defaultTimeout, isK8sAPIRequest = false]: FetchOptionArgs
) =>
  commonFetchJSON<TResult>(
    url,
    applyOverrides(requestInit, {
      headers: {
        'Content-Type': `application/${
          requestInit.method === 'PATCH' ? 'json-patch+json' : 'json'
        };charset=UTF-8`,
      },
      body: JSON.stringify(data),
    }),
    timeout,
    isK8sAPIRequest,
  );

commonFetchJSON.put = async <TResult>(
  ...[
    url,
    data,
    requestInit = {},
    timeout = defaultTimeout,
    isK8sAPIRequest = false,
  ]: ResourceUpdateArgs
): Promise<TResult> =>
  commonFetchJSONWithBody(
    url,
    data,
    applyOverrides(requestInit, { method: 'PUT' }),
    timeout,
    isK8sAPIRequest,
  );

commonFetchJSON.post = async <TResult>(
  ...[
    url,
    data,
    requestInit = {},
    timeout = defaultTimeout,
    isK8sAPIRequest = false,
  ]: ResourceUpdateArgs
): Promise<TResult> =>
  commonFetchJSONWithBody(
    url,
    data,
    applyOverrides(requestInit, { method: 'POST' }),
    timeout,
    isK8sAPIRequest,
  );

commonFetchJSON.patch = async <TResult>(
  ...[
    url,
    data,
    requestInit = {},
    timeout = defaultTimeout,
    isK8sAPIRequest = false,
  ]: ResourceUpdateArgs
): Promise<TResult> =>
  commonFetchJSONWithBody(
    url,
    data,
    applyOverrides(requestInit, { method: 'PATCH' }),
    timeout,
    isK8sAPIRequest,
  );

commonFetchJSON.delete = async <TResult>(
  ...[
    url,
    data,
    requestInit = {},
    timeout = defaultTimeout,
    isK8sAPIRequest = false,
  ]: ResourceDeleteArgs
): Promise<TResult> => {
  const requestInitOverride = applyOverrides(requestInit, { method: 'DELETE' });

  return data
    ? commonFetchJSONWithBody(url, data, requestInitOverride, timeout, isK8sAPIRequest)
    : commonFetchJSON(url, requestInitOverride, timeout, isK8sAPIRequest);
};
