import { createAction, Property } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { mayanClient } from '../common/client';
import { mayanProps } from '../common/props';
import { pageFields, catalog } from './operation';

export const model = 'documents.documentsearchresult/';
export const searchActions = [
  createAction({
    auth: mayanAuth,
    name: 'search_documents',
    displayName: 'Search Documents',
    description: 'Find documents by a word or phrase across the fields indexed by Mayan.',
    props: {
      q: catalog.text({
        displayName: 'Search text',
        required: true,
        description: 'Enter a word or put a phrase in double quotes.',
      }),
      ...pageFields,
    },
    async run({ auth, propsValue }) {
      const query = { ...catalog.pagination(propsValue), q: (propsValue.q ?? '').trim() };
      if (!query.q) throw new Error('Enter search text.');
      return catalog.asPage({
        raw: await mayanClient.request({
          auth: auth.props,
          path: 'search/' + model,
          options: { query },
        }),
        page: query.page,
      });
    },
  }),
  createAction({
    auth: mayanAuth,
    name: 'advanced_search',
    displayName: 'Advanced Document Search',
    description:
      'Search specific Mayan fields. Use Get Document Search Fields to find additional field names.',
    props: { ...criteria(), ...pageFields },
    async run({ auth, propsValue }) {
      const query = { ...filters(propsValue), ...catalog.pagination(propsValue) };
      return catalog.asPage({
        raw: await mayanClient.request({
          auth: auth.props,
          path: 'search/advanced/' + model,
          options: { query },
        }),
        page: query.page,
      });
    },
  }),
  createAction({
    auth: mayanAuth,
    name: 'save_search_results',
    displayName: 'Save Document Search Results',
    description:
      'Create a temporary result set in Mayan. Read it with List Saved Results before it expires.',
    props: criteria(),
    errorHandlingOptions: {
      retryOnFailure: { defaultValue: false, hide: true },
      continueOnFailure: { defaultValue: false },
    },
    async run({ auth, propsValue }) {
      return mayanClient.request({
        auth: auth.props,
        path: 'saved_resultsets/' + model,
        options: {
          method: 'POST',
          query: filters(propsValue),
        },
      });
    },
  }),
];

function criteria() {
  return {
    label: catalog.text({ displayName: 'Document label', required: false }),
    description: catalog.text({ displayName: 'Description contains', required: false }),
    fields: Property.Object({
      displayName: 'Other search fields',
      required: false,
      description:
        'Use Mayan field names and text values. For example, enter uuid as the key and a document UUID as the value.',
    }),
    matchAll: Property.Checkbox({
      displayName: 'Match all fields',
      required: false,
      defaultValue: true,
    }),
  };
}

function filters(values: Record<string, unknown>) {
  const extra = values['fields'];
  const query: Record<string, string> = {};
  for (const [key, value] of Object.entries({
    label: values['label'],
    description: values['description'],
    ...(mayanProps.record(extra) ? extra : {}),
  })) {
    if (value === undefined || value === '') continue;
    if (
      !/^[a-zA-Z][\w.]*$/.test(key) ||
      ['constructor', 'page', 'page_size', 'format'].includes(key) ||
      typeof value !== 'string'
    )
      throw new Error('Provide valid search field names with text values.');
    query[key] = value;
  }
  if (!Object.keys(query).length) throw new Error('Specify at least one search field.');
  return { ...query, _match_all: values['matchAll'] === false ? 'no' : 'yes' };
}
