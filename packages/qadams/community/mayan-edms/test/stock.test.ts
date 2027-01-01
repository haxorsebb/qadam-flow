import { randomUUID } from 'node:crypto';
import { AppConnectionType, createMockActionContext } from '@aiqadam/qadams-framework';
import { expect, it } from 'vitest';
import { mayanEdms } from '../src';
import { mayanAuth } from '../src/lib/auth';
import { mayanProps } from '../src/lib/common/props';

it.runIf(process.env['MAYAN_TEST_CATALOG'] === '1')(
  'stock Mayan: document lifecycle, access, saved searches and organization',
  async () => {
    const baseUrl = process.env['MAYAN_URL'];
    const token = process.env['MAYAN_TOKEN'];
    const restricted = process.env['MAYAN_RESTRICTED_TOKEN'];
    if (!baseUrl || !token || !restricted) throw new Error('Provide the URL and both test connections.');
    const document_type_id = mayanProps.id(process.env['MAYAN_TEST_DOCUMENT_TYPE_ID']);
    const metadata_type_id = mayanProps.id(process.env['MAYAN_TEST_METADATA_TYPE_ID']);
    const tag = mayanProps.id(process.env['MAYAN_TAG_ID']);
    const cabinetId = mayanProps.id(process.env['MAYAN_CABINET_ID']);
    const auth = { baseUrl, token };
    const validate = (key: string) =>
      mayanAuth.validate?.({ auth: { ...auth, token: key }, server: { apiUrl: '', publicUrl: '' } });
    expect(await validate(token)).toEqual({ valid: true });
    expect(await validate('invalid-fixture-token')).toMatchObject({ valid: false });
    async function run(name: string, propsValue: Record<string, unknown>, key = auth.token) {
      const action = mayanEdms.getAction(name);
      if (!action) throw new Error('Missing action ' + name);
      const result = await action.run({
        ...createMockActionContext({ propsValue }),
        auth: { type: AppConnectionType.CUSTOM_AUTH, props: { ...auth, token: key } },
      });
      if (!mayanProps.record(result)) throw new Error('Unexpected result for ' + name);
      return result;
    }
    const label = 'qadam' + randomUUID().replaceAll('-', '');
    const created = await run('create_document', { label, document_type_id });
    const documentId = mayanProps.id(created['id']);
    expect(await run('get_document', { documentId })).toMatchObject({ label });
    await expect(run('get_document', { documentId }, restricted)).rejects.toMatchObject({
      status: expect.toBeOneOf([403, 404]),
    });
    const role_id = mayanProps.id(process.env['MAYAN_RESTRICTED_ROLE_ID']);
    const rule = await run('create_acl', { documentId, role_id });
    const acl = { documentId, aclId: mayanProps.id(rule['id']), permission: 'documents.document_view' };
    await run('add_acl_permission', acl);
    expect(await run('get_document', { documentId }, restricted)).toMatchObject({ label });
    await run('remove_acl_permission', acl);
    await expect(run('get_document', { documentId }, restricted)).rejects.toMatchObject({
      status: expect.toBeOneOf([403, 404]),
    });
    await run('check_out', {
      document_pk: documentId,
      block_new_file: true,
      expiration_datetime: new Date(Date.now() + 3600000).toISOString(),
    });
    expect(await run('get_checkout', { documentId })).toMatchObject({ document: { id: documentId } });
    await run('check_in', { documentId, confirm: true });
    const revised = await run('update_document', { documentId, description: label });
    expect(revised['description']).toBe(label);
    const added = await run('add_metadata', { documentId, metadata_type_id, value: label });
    const metadataId = mayanProps.id(added['id']);
    expect(await run('update_metadata', { documentId, metadataId, value: 'edited' })).toMatchObject({
      value: 'edited',
    });
    await run('attach_tag', { documentId, tag });
    expect(await run('list_document_tags', { documentId })).toMatchObject({
      results: expect.arrayContaining([expect.objectContaining({ id: tag })]),
    });
    await run('add_to_cabinet', { document: documentId, cabinetId });
    expect(await run('list_document_cabinets', { documentId })).toMatchObject({
      results: expect.arrayContaining([expect.objectContaining({ id: cabinetId })]),
    });
    const comment = await run('create_comment', { documentId, text: label });
    expect(await run('get_comment', { documentId, commentId: comment['id'] })).toMatchObject({
      text: label,
    });
    const sample = mayanProps.id(process.env['MAYAN_DOCUMENT_ID']);
    const existing = await run('get_document', { documentId: sample });
    const query = existing['label'];
    const expected = { results: expect.arrayContaining([expect.objectContaining({ id: sample })]) };
    expect(await run('search_documents', { q: query })).toMatchObject(expected);
    expect(await run('advanced_search', { label: query })).toMatchObject(expected);
    const saved = await run('save_search_results', { label: query });
    const resultSetId = mayanProps.id(saved['id']);
    expect(await run('list_saved_results', { resultSetId })).toMatchObject(expected);
    await run('delete_saved_search', { resultSetId, confirm: true });
    await run('remove_tag', { documentId, tag });
    await run('remove_from_cabinet', { document: documentId, cabinetId });
    await run('delete_metadata', { documentId, metadataId, confirm: true });
    expect(await run('trash_document', { documentId, confirm: true })).toMatchObject({
      status: 'accepted',
    });
    await expect
      .poll(() => run('get_trashed_document', { trashedDocumentId: documentId }), {
        timeout: 30000,
        interval: 1000,
      })
      .toMatchObject({ label });
    await run('restore_document', { trashedDocumentId: documentId });
    expect(await run('get_document', { documentId })).toMatchObject({ label });
  },
  150000
);
