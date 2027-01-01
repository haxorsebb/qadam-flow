import { DynamicPropsValue, Property, tryCatch } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { Credentials, MayanError, mayanClient, pageContentLimit } from '../common/client';
import { mayanProps } from '../common/props';

const maxPageCharacters = 250_000;

export const uploadParsing = {
  property: Property.DynamicProperties({
    displayName: 'Parsing options',
    required: false,
    auth: mayanAuth,
    refreshers: ['sourceId'],
    props: async (input): Promise<DynamicPropsValue> => {
      // The editor sends refreshers only. Schema-less runs pass the full input here.
      // Let resolve() validate that input and do the sole runtime capability check.
      if (Object.hasOwn(input, 'parsing')) return {};
      const { auth, sourceId } = input;
      // The editor rebuilds drafts from returned keys. Empty Markdown renders nothing,
      // but retains a saved value if discovery fails or the source loses a capability.
      const hidden = Property.MarkDown({ value: '' });
      const fields: DynamicPropsValue = {
        pageContent: { ...hidden, defaultValue: [] },
        skipAutoParsing: { ...hidden, defaultValue: false },
      };
      if (!auth || !sourceId) return fields;
      const { data } = await tryCatch(() =>
        discover({ auth: auth.props, sourceId: mayanProps.id(sourceId) })
      );
      if (data?.has('page_content')) {
        fields['pageContent'] = Property.Array({
          displayName: 'Page content',
          description:
            'Supply one string per page in order. Use an empty string for a blank page. Requires Import parsed page content at upload on the document type. Automatic parsing can replace this text.',
          required: false,
        });
      }
      if (data?.has('skip_auto_parsing')) {
        fields['skipAutoParsing'] = Property.Checkbox({
          displayName: 'Skip automatic parsing',
          description:
            'Enable to prevent another parse of this file. Otherwise Mayan follows the document type setting, even with page content. Version OCR is unchanged.',
          required: false,
          defaultValue: false,
        });
      }
      return fields;
    },
  }),
  resolve,
};

async function discover({ auth, sourceId }: Source) {
  const action = await mayanClient.request<unknown>({
    auth,
    path: `sources/${sourceId}/actions/document_upload/`,
    options: { timeout: 10000 },
  });
  if (
    !mayanProps.record(action) ||
    action['source_id'] !== sourceId ||
    action['name'] !== 'document_upload' ||
    !Array.isArray(action['interfaces'])
  )
    return undefined;
  const api = action['interfaces'].find(
    (entry: unknown) => mayanProps.record(entry) && entry['name'] === 'RESTAPI'
  );
  if (!mayanProps.record(api) || !Array.isArray(api['arguments'])) return undefined;
  return new Set(api['arguments'].filter(mayanProps.record).map((arg) => arg['name']));
}

async function resolve({ auth, sourceId, value }: Source & { value: unknown }) {
  if (value == null) return {};
  if (
    !mayanProps.record(value) ||
    Object.keys(value).some((key) => key !== 'pageContent' && key !== 'skipAutoParsing')
  ) {
    throw new Error('Check the parsing options for Mayan source ' + sourceId + '.');
  }
  const skip = value['skipAutoParsing'];
  if (skip !== undefined && typeof skip !== 'boolean') {
    throw new Error('Skip automatic parsing must be a boolean.');
  }
  const pages = validatePages(value['pageContent']);
  if (!pages && !skip) return {};

  // Saved flows may now point at another source. Older servers silently ignore unknown arguments.
  const { data, error } = await tryCatch(() => discover({ auth, sourceId }));
  const missing = [];
  if (pages && !data?.has('page_content')) missing.push('Page content (page_content)');
  if (skip && !data?.has('skip_auto_parsing'))
    missing.push('Skip automatic parsing (skip_auto_parsing)');
  if (missing.length) {
    const reason = data ? 'does not support' : 'could not confirm support for';
    throw new Error(
      `Mayan source ${sourceId} ${reason} ${missing.join(' and ')}. No file was uploaded.` +
        (error instanceof MayanError ? ' ' + error.message : '')
    );
  }
  return { pages, skipAutoParsing: skip };
}

function validatePages(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 300) {
    throw new Error('Page content must be an ordered array of up to 300 strings.');
  }
  // The builder initializes optional array controls with an empty list.
  if (!value.length) return undefined;
  let bytes = 1;
  for (const page of value) {
    // Mayan counts Unicode code points. A single character can occupy two UTF-16 units.
    if (
      typeof page !== 'string' ||
      page.length > 2 * maxPageCharacters ||
      page.includes('\0') ||
      /[\uD800-\uDFFF]/u.test(page) ||
      (page.length > maxPageCharacters && Array.from(page).length > maxPageCharacters)
    ) {
      throw new Error('Each page must be valid text of up to 250,000 characters, without null bytes.');
    }
    bytes += Buffer.byteLength(JSON.stringify(page)) + 1;
    if (bytes > pageContentLimit) throw new Error('Page content exceeds the 2 MiB limit.');
  }
  return value;
}

type Source = { auth: Credentials; sourceId: number };
