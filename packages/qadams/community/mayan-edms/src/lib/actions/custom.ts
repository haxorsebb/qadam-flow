import { createAction, Property } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { RequestOptions, mayanClient } from '../common/client';
import { mayanProps } from '../common/props';
import { confirmation } from './operation';

export const customApiCall = createAction({
  name: 'custom_api_call',
  displayName: 'Custom API Call',
  auth: mayanAuth,
  description:
    'Call a JSON resource relative to /api/v4/. Use native file actions for binary transfers. Never include credentials.',
  audience: 'human',
  props: {
    method: Property.StaticDropdown({
      displayName: 'Method',
      required: true,
      defaultValue: 'GET',
      options: {
        options: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'].map((value) => ({ value, label: value })),
      },
    }),
    path: Property.ShortText({
      displayName: 'Resource path',
      description: 'For example, documents/42/comments/. Do not include an origin, query or fragment.',
      required: true,
    }),
    query: Property.Object({ displayName: 'Query parameters', required: false }),
    body: Property.Json({ displayName: 'JSON body', required: false }),
    confirm: { ...confirmation, required: false },
  },
  errorHandlingOptions: {
    retryOnFailure: { defaultValue: false, hide: true },
    continueOnFailure: { defaultValue: false },
  },
  async run({ auth, propsValue }) {
    const { path, method, query, body, confirm } = propsValue;
    if (!isMethod(method)) throw new Error('Choose a supported HTTP method.');
    if (method === 'DELETE' && confirm !== true) throw new Error('Confirm deletion before continuing.');
    if ((method === 'GET' || method === 'DELETE') && body && Object.keys(body).length)
      throw new Error('This method does not accept a request body.');
    if (
      (method === 'POST' && /^keys\/?$/i.test(path)) ||
      /^(credentials|server_side_events)(\/|$)/i.test(path) ||
      /\/(?:download|image|navigate)\/?$/i.test(path)
    )
      throw new Error('Use a JSON resource without credentials, redirects or file data.');
    checkFields(query);
    checkFields(body);
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(query ?? {})) {
      if (!['string', 'number', 'boolean'].includes(typeof value))
        throw new Error('Use scalar query values.');
      params[key] = String(value);
    }
    const { status, body: result } = await mayanClient.send<unknown>({
      auth: auth.props,
      path,
      options: {
        method,
        query: params,
        body: method === 'GET' || method === 'DELETE' ? undefined : body,
      },
    });
    if (status === 202) return { status: 'accepted', result: result || null };
    return result === '' || result === undefined ? { success: true } : result;
  },
});

function isMethod(value: unknown): value is NonNullable<RequestOptions['method']> {
  return typeof value === 'string' && ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(value);
}

function checkFields(value: unknown): void {
  if (Array.isArray(value)) value.forEach(checkFields);
  if (!mayanProps.record(value)) return;
  for (const [key, child] of Object.entries(value)) {
    if (
      /^(?:__proto__|constructor|prototype|authorization|access_token|refresh_token|key_data|token|password|passphrase|api_key|secret|cookie|headers|_method|method_override|backend_data)$/i.test(
        key
      )
    ) {
      throw new Error('Do not supply credentials, headers, backend secrets or method overrides.');
    }
    checkFields(child);
  }
}
