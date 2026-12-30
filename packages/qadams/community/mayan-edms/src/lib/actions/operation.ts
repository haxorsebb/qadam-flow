import { createAction, InputPropertyMap, Property } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { send, RequestOptions } from '../common/client';
import { id, picker, record, resolvePath } from '../common/props';

export const pageFields = {
  page: Property.Number({ displayName: 'Page', defaultValue: 1, required: false }),
  pageSize: Property.Number({
    displayName: 'Results per page',
    description: 'From 1 to 100. Mayan may apply a smaller limit.',
    defaultValue: 25,
    required: false,
  }),
};

export const confirmation = Property.Checkbox({
  displayName: 'Confirm deletion',
  description: 'Only enable this for an intentional deletion. This operation may be irreversible.',
  required: true,
  defaultValue: false,
});

export function pagination(values: Record<string, unknown>) {
  const page = id(values['page'] ?? 1);
  const page_size = id(values['pageSize'] ?? 25);
  if (page_size > 100) throw new Error('Choose a page size between 1 and 100.');
  return { page, page_size };
}

export function asPage(raw: unknown, page: number) {
  const data = record(raw) ? raw : {};
  const results = Array.isArray(raw) ? raw : data['results'];
  if (!Array.isArray(results)) throw new Error('Mayan did not return a list for this resource.');
  return {
    results,
    count: data['count'] ?? results.length,
    page,
    nextPage: data['next'] ? page + 1 : null,
  };
}

export function text(displayName: string, required = true, description?: string) {
  return Property.ShortText({ displayName, required, description });
}
export function flag(displayName: string, required = false) {
  // The editor initializes even untouched checkboxes to false. An unset
  // optional dropdown must leave the existing value or server default alone.
  if (required) return Property.Checkbox({ displayName, required: true });
  return Property.StaticDropdown({
    displayName,
    required: false,
    options: {
      options: [
        { label: 'Yes', value: true },
        { label: 'No', value: false },
      ],
    },
  });
}
export function count(displayName: string, required = true) {
  return Property.Number({ displayName, required });
}

export function operation(
  name: string,
  displayName: string,
  method: Method,
  path: string,
  fields: InputPropertyMap = {},
  description?: string
): Operation {
  return { name, displayName, method, path, fields, description };
}
export function list(name: string, displayName: string, path: string): Operation {
  return { ...operation('list_' + name, 'List ' + displayName, 'GET', path), paged: true };
}
export function get(name: string, displayName: string, path: string) {
  return operation('get_' + name, 'Get ' + displayName, 'GET', path);
}

export function resource(r: Resource): Operation[] {
  const {
    name,
    label,
    path,
    key,
    fields,
    editable,
    plural = label + 's',
    many = name + 's',
    readOnly,
  } = r;
  const detail = path + '{' + key + '}/';
  const actions = [list(many, plural, path), get(name, label, detail)];
  if (readOnly) return actions;
  const updates = editable ?? fields;
  return [
    ...actions,
    ...(fields ? [operation('create_' + name, 'Create ' + label, 'POST', path, fields)] : []),
    ...(updates
      ? [
          operation(
            'update_' + name,
            'Update ' + label,
            'PATCH',
            detail,
            Object.fromEntries(Object.entries(updates).map(([k, v]) => [k, { ...v, required: false }])),
            'Change only the specified fields. Leave other fields unmapped.'
          ),
        ]
      : []),
    operation('delete_' + name, 'Delete ' + label, 'DELETE', detail),
  ];
}

export function actionFor(op: Operation) {
  const { name, method, path, displayName, fields, paged } = op;
  const params = Object.fromEntries(
    Array.from(path.matchAll(/\{(\w+)\}/g), (m) => {
      const key = m[1];
      const parent = key === 'documentId' ? 'documents/' : path.slice(0, m.index);
      const refresh = Array.from(parent.matchAll(/\{(\w+)\}/g), (r) => r[1]);
      return [key, picker(idLabel(key), parent, refresh)];
    })
  );
  const deleteOp = method === 'DELETE';
  const props: InputPropertyMap = {
    ...params,
    ...fields,
    ...(paged ? pageFields : {}),
    ...(deleteOp ? { confirm: confirmation } : {}),
  };
  return createAction({
    name,
    displayName,
    auth: mayanAuth,
    description:
      op.description ??
      (paged
        ? 'Return one page of ' +
          displayName
            .replace(/^Admin · /, '')
            .slice(5)
            .toLowerCase() +
          ' visible to this connection.'
        : displayName + ' in Mayan EDMS.'),
    props,
    audience: method === 'GET' && !op.admin ? 'both' : 'human',
    aiMetadata: { idempotent: method === 'GET' },
    ...(method === 'GET'
      ? {}
      : {
          errorHandlingOptions: {
            retryOnFailure: { defaultValue: false, hide: true },
            continueOnFailure: { defaultValue: false },
          },
        }),
    async run({ auth, propsValue }) {
      const values: Record<string, unknown> = propsValue;
      if (deleteOp && values['confirm'] !== true) throw new Error('Confirm deletion before continuing.');
      const payload: Record<string, unknown> = {};
      for (const [k, field] of Object.entries(fields)) {
        const value = values[k];
        if (value === undefined || value === null || value === '') {
          if (field.required) throw new Error('Provide ' + field.displayName + '.');
          continue;
        }
        // A transition form is a JSON object in the editor, but a JSON-encoded text field in Mayan.
        if (k === 'extra_data') {
          if (!record(value)) throw new Error('Transition fields must be a JSON object.');
          payload[k] = JSON.stringify(value);
        } else payload[k] = value;
      }
      if (method === 'PATCH' && !Object.keys(payload).length)
        throw new Error('Choose at least one field to update.');
      const query = paged ? pagination(values) : undefined;
      const body = method === 'GET' || deleteOp ? undefined : payload;
      const { status, body: result } = await send<unknown>(auth.props, resolvePath(path, values), {
        method,
        body,
        query,
      });
      if (query) return asPage(result, query.page);
      const ids = Object.fromEntries(Object.keys(params).map((k) => [k, id(values[k])]));
      if (status === 202) return { ...ids, status: 'accepted', result: result || null };
      return record(result) ? { ...result, ...ids } : { ...ids, success: true, result: result || null };
    },
  });
}

function idLabel(key: string) {
  const label = key
    .replace(/Id$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase();
  return label[0].toUpperCase() + label.slice(1);
}

type Method = NonNullable<RequestOptions['method']>;
type Operation = {
  name: string;
  displayName: string;
  method: Method;
  path: string;
  fields: InputPropertyMap;
  description?: string;
  paged?: boolean;
  admin?: boolean;
};
type Resource = {
  name: string;
  label: string;
  path: string;
  key: string;
  plural?: string;
  many?: string;
  fields?: InputPropertyMap;
  editable?: InputPropertyMap;
  readOnly?: boolean;
};
