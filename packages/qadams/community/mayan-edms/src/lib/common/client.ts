import { HttpMethod, httpClient } from '@aiqadam/qadams-common';
import { tryCatch, tryCatchSync } from '@aiqadam/qadams-framework';
import axios from 'axios';

export class MayanError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'MayanError';
  }
}

const invalidJson = Symbol('invalid JSON');
export const fileLimit = 64 * 1024 * 1024;
export const pageContentLimit = 2 * 1024 * 1024;

export const mayanClient = { request, send, apiRoot };

function apiRoot(baseUrl: string) {
  const { data: url } = tryCatchSync(() => new URL(baseUrl));
  if (
    !url ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    !/^https:\/\/[^/?#@\\\s]+(?:\/[a-zA-Z0-9._~-]+)*\/?$/.test(baseUrl) ||
    /\/(?:\.|\.\.)(?:\/|$)/.test(baseUrl) ||
    /\/api(?:\/v\d+)?\/?$/i.test(baseUrl)
  ) {
    throw new MayanError(
      0,
      'Enter the HTTPS installation URL including any subpath, without credentials, query, fragment or /api/.'
    );
  }
  return url.href.replace(/\/$/, '') + '/api/v4/';
}

async function request<T>({ auth, path, options = {} }: RequestParameters): Promise<T> {
  return (await send<T>({ auth, path, options })).body;
}

async function send<T>({ auth, path, options = {} }: RequestParameters) {
  const root = apiRoot(auth.baseUrl);
  if (typeof auth.token !== 'string' || !/^[\w.-]{8,256}$/.test(auth.token)) {
    throw new MayanError(0, 'Supply only the Mayan token, without an authorization prefix.');
  }
  if (typeof path !== 'string' || path.length > 2048)
    throw new MayanError(0, 'Supply a valid resource path.');
  const route = path.replace(/\/$/, '');
  if (
    !route.split('/').every((part) => /^[\w~-][\w.~-]*$/.test(part)) ||
    /^(auth|batch_requests)(\/|$)/i.test(route)
  ) {
    throw new MayanError(
      0,
      'Use a relative Mayan API resource path. Authentication and batch routes are unavailable.'
    );
  }
  const method = options.method ?? 'GET';
  const queryParams = Object.fromEntries(
    Object.entries(options.query ?? {})
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, String(v)])
  );
  const timeout = Math.min(120000, Math.max(1, options.timeout ?? 30000));
  const deadline = Date.now() + timeout;
  const multipart = options.body instanceof FormData;
  // The SDK normally logs failed response bodies. Treat HTTP statuses as data so
  // a server echo of credentials or document text never enters that error path.
  const transport = axios.create({
    maxRedirects: 0,
    maxContentLength: options.binary ? fileLimit : 8 * 1024 * 1024,
    maxBodyLength: fileLimit + 1024 * 1024 + (multipart ? pageContentLimit : 0),
    validateStatus: () => true,
    // Apply this before the SDK receives the response, also for nested
    // workflow, source and mailing-profile configuration.
    transformResponse: [
      (raw: unknown) => {
        if (options.binary || typeof raw !== 'string' || !raw.length) return raw;
        const parsed = tryCatchSync(() =>
          JSON.parse(raw, (key: string, value: unknown) =>
            /^(backend_data|password|passphrase|access_token|refresh_token|token|secret|api_key|authorization|cookie|key_data)$/i.test(
              key
            )
              ? undefined
              : value
          )
        );
        if (parsed.error) return invalidJson;
        return parsed.data;
      },
    ],
    signal: AbortSignal.timeout(timeout),
  });
  for (let attempt = 0; ; attempt++) {
    const { data, error } = await tryCatch(() =>
      httpClient.sendRequest<T>(
        {
          url: root + route + '/',
          method: HttpMethod[method],
          queryParams,
          body: options.body,
          headers: {
            Authorization: 'Token ' + auth.token,
            Accept: options.binary ? '*/*' : 'application/json',
            ...(multipart ? { 'Content-Type': 'multipart/form-data' } : {}),
          },
          timeout,
          retries: 0,
          responseType: options.binary ? 'arraybuffer' : 'json',
        },
        transport
      )
    );
    if (error || !data) {
      // A stale keep-alive socket can close between polls. The original
      // deadline still applies, and no mutations are retried.
      if (method === 'GET' && attempt === 0 && Date.now() + 300 < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      throw new MayanError(
        0,
        'Mayan request failed. Check connectivity, TLS trust, timeout and transfer limits.' +
          (method === 'GET' ? '' : ' Verify the result in Mayan before retrying this write.')
      );
    }
    const { status, body, headers } = data;
    if (status >= 200 && status < 300) {
      if (
        options.binary &&
        (!Buffer.isBuffer(body) ||
          (!options.checkedOriginal &&
            /^(text\/html|application\/json)/i.test(String(headers?.['content-type'] ?? ''))))
      ) {
        throw new MayanError(0, 'Expected a binary response from Mayan.');
      }
      if (
        !options.binary &&
        (body === invalidJson ||
          (body === null && status === 200) ||
          (typeof body === 'string' && /^\s*</.test(body)))
      ) {
        throw new MayanError(0, 'Expected JSON. Check the installation URL and API access.');
      }
      if (
        Buffer.isBuffer(body) ? body.includes(auth.token) : JSON.stringify(body)?.includes(auth.token)
      ) {
        throw new MayanError(0, 'Mayan returned a credential in its response. Output suppressed.');
      }
      return { status, body };
    }
    const delay = retryDelay({ value: headers?.['retry-after'], attempt });
    if (
      method === 'GET' &&
      [429, 502, 503, 504].includes(status) &&
      attempt < 2 &&
      delay <= 5000 &&
      Date.now() + delay < deadline
    ) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      continue;
    }
    throw new MayanError(status, 'Mayan HTTP ' + status + '. ' + errorHint({ status, delay }));
  }
}

function retryDelay({ value, attempt }: { value: string | string[] | undefined; attempt: number }) {
  const header = Array.isArray(value) ? value[0] : value;
  if (header && /^\d+$/.test(header)) return Number(header) * 1000;
  if (header && Number.isFinite(Date.parse(header))) return Math.max(0, Date.parse(header) - Date.now());
  return 300 * 2 ** attempt;
}

function errorHint({ status, delay }: { status: number; delay: number }) {
  if (status >= 300 && status < 400)
    return 'Redirect refused. Use the canonical HTTPS installation URL.';
  if (status === 401) return 'Check the API token and account status.';
  if (status === 403) return 'Check the connection identity, roles and object permissions.';
  if (status === 404) return 'Resource absent or inaccessible. Check the URL, parent and ID.';
  if (status === 409) return 'Conflict. Refresh the resource before trying again.';
  if (status === 429) return 'Rate limited. Retry after ' + Math.ceil(delay / 1000) + ' seconds.';
  if (status >= 500) return 'Service failure. Verify the result of any write before retrying.';
  return 'Check required fields, IDs and data types for this Mayan version.';
}

export type Credentials = { baseUrl: string; token: string };
export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  binary?: boolean;
  checkedOriginal?: boolean;
  timeout?: number;
  query?: Record<string, string | number | boolean | undefined>;
};

type RequestParameters = { auth: Credentials; path: string; options?: RequestOptions };
