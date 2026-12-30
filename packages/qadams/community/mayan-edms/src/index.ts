import { createQadam, QadamCategory } from '@aiqadam/qadams-framework';
import { actions } from './lib/actions';
import { mayanAuth } from './lib/auth';
import { fileActions } from './lib/files';
import { triggers } from './lib/triggers';

export const mayanEdms = createQadam({
  displayName: 'Mayan EDMS',
  description:
    'Archive and find documents, manage metadata and advance document workflows on your Mayan EDMS server.',
  logoUrl: '/assets/qadams/mayan-edms.svg',
  categories: [QadamCategory.PRODUCTIVITY],
  authors: ['haxorsebb'],
  auth: mayanAuth,
  actions: [...fileActions, ...actions],
  triggers,
});
