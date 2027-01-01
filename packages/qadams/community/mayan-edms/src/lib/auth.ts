import { QadamAuth, Property, tryCatch } from '@aiqadam/qadams-framework';
import { MayanError, mayanClient } from './common/client';

export const mayanAuth = QadamAuth.CustomAuth({
  displayName: 'Mayan EDMS connection',
  description: [
    '1. Enter your Mayan HTTPS address, including any installation subpath.',
    '2. Obtain a token from your administrator or submit your username and password directly to Mayan at POST /api/v4/auth/token/obtain/ over HTTPS.',
    '3. Paste only the returned token. Everyone using this connection acts with its owner’s Mayan permissions.',
  ].join('\n'),
  required: true,
  props: {
    baseUrl: Property.ShortText({
      displayName: 'Installation URL',
      description: 'For example, https://archive.example.org/office',
      required: true,
    }),
    token: QadamAuth.SecretText({ displayName: 'API token', required: true }),
  },
  validate: async ({ auth }) => {
    const { data, error } = await tryCatch(() =>
      mayanClient.request<{ id: number; is_active?: boolean }>({ auth, path: 'users/current/' })
    );
    if (data && Number.isSafeInteger(data.id) && data.id > 0 && data.is_active !== false)
      return { valid: true };
    return {
      valid: false,
      error: error instanceof MayanError ? error.message : 'Mayan did not identify an active account.',
    };
  },
});
