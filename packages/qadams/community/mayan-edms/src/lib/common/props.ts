import { Property, tryCatch } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { MayanError, mayanClient } from './client';

export const mayanProps = { resolvePath, picker, id, record };

function id(value: unknown): number {
  if (
    (typeof value !== 'string' && typeof value !== 'number') ||
    !/^[1-9]\d*$/.test(String(value)) ||
    !Number.isSafeInteger(Number(value))
  ) {
    throw new Error('Select an item or supply its positive numeric Mayan ID.');
  }
  return Number(value);
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function resolvePath({ path, values }: { path: string; values: Record<string, unknown> }) {
  return path.replace(/\{(\w+)\}/g, (_, key: string) => String(id(values[key])));
}

function picker<R extends boolean = true>({
  label,
  path,
  parentKeys = [],
  required = true,
}: {
  label: string;
  path: string;
  parentKeys?: string[];
  required?: R | true;
}) {
  return Property.Dropdown({
    displayName: label,
    description:
      'Search by name where supported. Append #2 for page 2 or switch to a dynamic value to supply a numeric ID.',
    required,
    auth: mayanAuth,
    refreshers: parentKeys,
    refreshOnSearch: true,
    options: async (values, ctx) => {
      const auth = values.auth;
      if (!auth) return { disabled: true, options: [], placeholder: 'Connect to Mayan first.' };
      if (parentKeys.some((key) => !values[key]))
        return { disabled: true, options: [], placeholder: 'Select the parent item first.' };
      const search = (ctx.searchValue ?? '').trim();
      const page = Number(search.match(/(?:^|\s)#([1-9]\d{0,6})$/)?.[1] ?? 1);
      const term = search.replace(/(?:^|\s)#[1-9]\d{0,6}$/, '').trim();
      const { data, error } = await tryCatch(() =>
        mayanClient.request<unknown>({
          auth: auth.props,
          path: resolvePath({ path, values }),
          options: {
            query: { page, page_size: 50, filter_q: term || undefined },
          },
        })
      );
      if (error)
        return {
          disabled: true,
          options: [],
          placeholder: error instanceof MayanError ? error.message : 'Could not load choices.',
        };
      const rows = record(data) ? data['results'] : data;
      const options = Array.isArray(rows)
        ? rows.filter(record).flatMap((row) => {
            const key = row['id'];
            if (typeof key !== 'number') return [];
            const name = displayLabel(row);
            // These endpoints ignore filter_q on stock Mayan. Restrict results
            // to matches on this page without walking large collections.
            if (
              term &&
              /^(?:workflow_templates|sources)\//.test(path) &&
              !name.toLowerCase().includes(term.toLowerCase())
            )
              return [];
            return [{ label: (name ? name + ' ' : '') + '(#' + key + ')', value: key }];
          })
        : [];
      return {
        options,
        placeholder:
          record(data) && data['next']
            ? 'Search or type #' + (page + 1) + ' for the next page.'
            : 'Choose an item.',
      };
    },
  });
}

function displayLabel(row: Record<string, unknown>): string {
  for (const key of [
    'label',
    'name',
    'username',
    'filename',
    'title',
    'full_name',
    'value',
    'datetime_created',
    'timestamp',
    'page_number',
    'version_number',
    'text',
    'model',
    'description',
  ]) {
    const value = row[key];
    if ((typeof value === 'string' && value.length > 0) || typeof value === 'number')
      return String(value).slice(0, 120);
  }
  for (const key of [
    'metadata_type',
    'workflow',
    'transition',
    'document',
    'role',
    'permission',
    'driver',
    'workflow_template',
  ]) {
    const nested = row[key];
    if (record(nested)) return displayLabel(nested);
  }
  return '';
}
