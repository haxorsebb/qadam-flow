import { createAction, InputPropertyMap, Property } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { RequestOptions, mayanClient } from '../common/client';
import { mayanProps } from '../common/props';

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

export const catalog = {
  pagination,
  asPage,
  text,
  flag,
  count,
  operation,
  list,
  get,
  resource,
  actionFor,
};

function pagination(values: Record<string, unknown>) {
  const page = mayanProps.id(values['page'] ?? 1);
  const page_size = mayanProps.id(values['pageSize'] ?? 25);
  if (page_size > 100) throw new Error('Choose a page size between 1 and 100.');
  return { page, page_size };
}

function asPage({ raw, page }: { raw: unknown; page: number }) {
  const data = mayanProps.record(raw) ? raw : {};
  const results = Array.isArray(raw) ? raw : data['results'];
  if (!Array.isArray(results)) throw new Error('Mayan did not return a list for this resource.');
  return {
    results,
    count: data['count'] ?? results.length,
    page,
    nextPage: data['next'] ? page + 1 : null,
  };
}

function text({
  displayName,
  required = true,
  description,
}: {
  displayName: string;
  required?: boolean;
  description?: string;
}) {
  return Property.ShortText({ displayName, required, description });
}
function flag({ displayName, required = false }: FieldOptions) {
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
function count({ displayName, required = true }: FieldOptions) {
  return Property.Number({ displayName, required });
}

function operation({
  name,
  displayName,
  method,
  path,
  fields = {},
  description,
}: Omit<Operation, 'fields' | 'paged' | 'admin'> & { fields?: InputPropertyMap }): Operation {
  return { name, displayName, method, path, fields, description };
}
function list({ name, displayName, path }: Route): Operation {
  return {
    ...operation({ name: 'list_' + name, displayName: 'List ' + displayName, method: 'GET', path }),
    paged: true,
  };
}
function get({ name, displayName, path }: Route) {
  return operation({ name: 'get_' + name, displayName: 'Get ' + displayName, method: 'GET', path });
}

function resource(r: Resource): Operation[] {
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
  const actions = [
    list({ name: many, displayName: plural, path }),
    get({ name, displayName: label, path: detail }),
  ];
  if (readOnly) return actions;
  const updates = editable ?? fields;
  return [
    ...actions,
    ...(fields
      ? [
          operation({
            name: 'create_' + name,
            displayName: 'Create ' + label,
            method: 'POST',
            path,
            fields,
          }),
        ]
      : []),
    ...(updates
      ? [
          operation({
            name: 'update_' + name,
            displayName: 'Update ' + label,
            method: 'PATCH',
            path: detail,
            fields: Object.fromEntries(
              Object.entries(updates).map(([k, v]) => [k, { ...v, required: false }])
            ),
            description: 'Change only the specified fields. Leave other fields unmapped.',
          }),
        ]
      : []),
    operation({
      name: 'delete_' + name,
      displayName: 'Delete ' + label,
      method: 'DELETE',
      path: detail,
    }),
  ];
}

function actionFor(op: Operation) {
  const { name, method, path, displayName, fields, paged } = op;
  const params = Object.fromEntries(
    Array.from(path.matchAll(/\{(\w+)\}/g), (m) => {
      const key = m[1];
      const parent = key === 'documentId' ? 'documents/' : path.slice(0, m.index);
      const refresh = Array.from(parent.matchAll(/\{(\w+)\}/g), (r) => r[1]);
      return [key, mayanProps.picker({ label: idLabel(key), path: parent, parentKeys: refresh })];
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
          if (!mayanProps.record(value)) throw new Error('Transition fields must be a JSON object.');
          payload[k] = JSON.stringify(value);
        } else payload[k] = value;
      }
      if (method === 'PATCH' && !Object.keys(payload).length)
        throw new Error('Choose at least one field to update.');
      const query = paged ? pagination(values) : undefined;
      const body = method === 'GET' || deleteOp ? undefined : payload;
      const { status, body: result } = await mayanClient.send<unknown>({
        auth: auth.props,
        path: mayanProps.resolvePath({ path, values }),
        options: {
          method,
          body,
          query,
        },
      });
      if (query) return asPage({ raw: result, page: query.page });
      const ids = Object.fromEntries(Object.keys(params).map((k) => [k, mayanProps.id(values[k])]));
      if (status === 202) return { ...ids, status: 'accepted', result: result || null };
      return mayanProps.record(result)
        ? { ...result, ...ids }
        : { ...ids, success: true, result: result || null };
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

type Route = Pick<Operation, 'name' | 'displayName' | 'path'>;
type FieldOptions = { displayName: string; required?: boolean };
