import { httpClient } from '@aiqadam/qadams-common';
import { Action, AppConnectionType, createMockActionContext } from '@aiqadam/qadams-framework';
import axios from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mayanAuth } from '../src/lib/auth';
import { fileLimit, mayanClient } from '../src/lib/common/client';
import { customApiCall } from '../src/lib/actions/custom';

const auth = { baseUrl: 'https://archive.example.org/dms/', token: 'test-token' };
const validate = () => mayanAuth.validate?.({ auth, server: { apiUrl: '', publicUrl: '' } });
const root = 'https://archive.example.org/dms/api/v4/';

function custom(propsValue: Record<string, unknown>) {
  const action: Action = customApiCall;
  return action.run({
    ...createMockActionContext({ propsValue }),
    auth: { type: AppConnectionType.CUSTOM_AUTH, props: auth },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Mayan connection', () => {
  it('uses the owner identity with one scheme, a subpath and bounded non-redirecting transport', async () => {
    const send = vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({ status: 200, body: { id: 7 } });
    expect(await validate()).toEqual({ valid: true });
    const [req, transport] = send.mock.calls[0];
    expect(req.url).toBe(root + 'users/current/');
    expect(req.headers?.['Authorization']).toBe('Token ' + auth.token);
    expect(transport?.defaults).toMatchObject({
      maxRedirects: 0,
      maxContentLength: 8 * 1024 * 1024,
      maxBodyLength: fileLimit + 1024 * 1024,
    });
    expect(transport?.defaults.validateStatus?.(403)).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each([{}, { id: null }, { id: 1, is_active: false }])(
    'rejects anonymous and inactive responses %o',
    async (body) => {
      vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({ status: 200, body });
      expect(await validate()).toMatchObject({ valid: false });
    }
  );

  it.each([
    'http://example.org',
    'https://user:a@example.org',
    'https://host/../dms',
    'https://host/path?next=1',
    'https://host/#x',
    'https://host/api/v4/',
    'https://host/a%2fb',
    'https://host\\other',
  ])('rejects %s', (url) => {
    expect(() => mayanClient.apiRoot(url)).toThrow(/HTTPS installation/);
  });

  it.each([301, 302, 307, 308, 400, 401, 403, 404, 409, 500])(
    'redacts HTTP %i with no redirect or fallback',
    async (status) => {
      const send = vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({
        status,
        body: { secret: auth.token },
        headers: { location: 'https://example.net' },
      });
      const result = await validate();
      expect(result).toMatchObject({ valid: false, error: expect.stringContaining(String(status)) });
      expect(JSON.stringify(result)).not.toContain(auth.token);
      expect(send).toHaveBeenCalledTimes(1);
    }
  );

  it('honors Retry-After only within the original time budget', async () => {
    vi.useFakeTimers();
    const send = vi
      .spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce({ status: 429, headers: { 'retry-after': '2' }, body: {} })
      .mockResolvedValueOnce({ status: 200, body: { id: 5 } })
      .mockResolvedValueOnce({ status: 429, headers: { 'retry-after': '90' }, body: {} });
    const result = validate();
    await vi.advanceTimersByTimeAsync(1999);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await result).toEqual({ valid: true });
    expect(await validate()).toMatchObject({
      valid: false,
      error: expect.stringContaining('90 seconds'),
    });
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('never retries an uncertain write or leaks a transport error', async () => {
    const send = vi.spyOn(httpClient, 'sendRequest').mockRejectedValue(new Error(auth.token));
    await expect(
      mayanClient.request({ auth, path: 'documents/', options: { method: 'POST' } })
    ).rejects.toThrow(/Verify the result/);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('drops reflected secrets even from a successful JSON response', async () => {
    vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({
      status: 200,
      body: { id: 1, nested: [auth.token] },
    });
    await expect(mayanClient.request({ auth, path: 'users/current/' })).rejects.toThrow(/suppressed/);
  });
});

describe('Custom API Call', () => {
  it.each([
    'https://other.invalid/',
    '//other.invalid/',
    '/users/',
    '../',
    'docs/../',
    'docs/%2F',
    'a\\b',
    'a?b=x',
    'a#b',
    'auth/token/obtain/',
    'batch_requests/',
    'credentials/',
    'assets/3/image/',
  ])('blocks %s', async (path) => {
    const send = vi.spyOn(httpClient, 'sendRequest');
    await expect(custom({ method: 'GET', path })).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  });

  it('ignores injected request settings and preserves configured origin', async () => {
    const send = vi
      .spyOn(httpClient, 'sendRequest')
      .mockResolvedValue({ status: 200, body: { ok: true } });
    await custom({
      method: 'GET',
      path: 'roles',
      headers: { Authorization: 'other' },
      query: { page: 3 },
    });
    expect(send.mock.calls[0][0]).toMatchObject({
      url: root + 'roles/',
      headers: { Authorization: 'Token ' + auth.token },
      queryParams: { page: '3' },
    });
  });

  it('blocks credential fields, overrides and unconfirmed deletion', async () => {
    const send = vi.spyOn(httpClient, 'sendRequest');
    await expect(custom({ method: 'POST', path: 'keys/', body: {} })).rejects.toThrow();
    for (const body of [
      { key_data: 'test' },
      { nested: { refresh_token: 'test' } },
      { nested: [{ password: 'bad' }] },
      { _method: 'DELETE' },
      { headers: {} },
    ]) {
      await expect(custom({ method: 'POST', path: 'users/', body })).rejects.toThrow();
    }
    await expect(custom({ method: 'DELETE', path: 'trashed_documents/1/' })).rejects.toThrow(/Confirm/);
    expect(send).not.toHaveBeenCalled();
  });
});

it.each([200, 201, 202])('rejects malformed JSON on HTTP %i through the real SDK', async (status) => {
  const create = axios.create.bind(axios);
  vi.spyOn(axios, 'create').mockImplementation((config) =>
    create({
      ...config,
      adapter: async (requestConfig) => ({
        status,
        statusText: 'OK',
        headers: {},
        data: '{"id":',
        config: requestConfig,
      }),
    })
  );
  await expect(
    mayanClient.request({ auth, path: 'documents/', options: { method: 'POST' } })
  ).rejects.toThrow(/Expected JSON/);
});
it('redacts nested backend configuration before returning results', async () => {
  const create = axios.create.bind(axios);
  vi.spyOn(axios, 'create').mockImplementation((config) =>
    create({
      ...config,
      adapter: async (requestConfig) => ({
        status: 200,
        statusText: 'OK',
        headers: {},
        data: JSON.stringify({ results: [{ id: 2, backend_data: 'secret', token: 'fake' }] }),
        config: requestConfig,
      }),
    })
  );
  expect(await mayanClient.request({ auth, path: 'sources/' })).toEqual({ results: [{ id: 2 }] });
});

it('refuses reflected credentials in binary responses', async () => {
  vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({
    status: 200,
    body: Buffer.from('Token ' + auth.token),
  });
  await expect(
    mayanClient.request({ auth, path: 'downloads/1/download/', options: { binary: true } })
  ).rejects.toThrow(/suppressed/);
});
