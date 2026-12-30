import { createAction, Property } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { request } from '../common/client';
import { record } from '../common/props';
import { asPage, pageFields, pagination, text } from './operation';

export const model = 'documents.documentsearchresult/';
export const searchActions = [
  createAction({
    auth: mayanAuth,
    name: 'search_documents',
    displayName: 'Search Documents',
    description: 'Find documents by a word or phrase across the fields indexed by Mayan.',
    props: {
      q: text('Search text', true, 'Enter a word or put a phrase in double quotes.'),
      ...pageFields,
    },
    async run({ auth, propsValue }) {
      const query = { ...pagination(propsValue), q: (propsValue.q ?? '').trim() };
      if (!query.q) throw new Error('Enter search text.');
      return asPage(await request(auth.props, 'search/' + model, { query }), query.page);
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
      const query = { ...filters(propsValue), ...pagination(propsValue) };
      return asPage(await request(auth.props, 'search/advanced/' + model, { query }), query.page);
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
      return request(auth.props, 'saved_resultsets/' + model, {
        method: 'POST',
        query: filters(propsValue),
      });
    },
  }),
];

function criteria() {
  return {
    label: text('Document label', false),
    description: text('Description contains', false),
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
    ...(record(extra) ? extra : {}),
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
