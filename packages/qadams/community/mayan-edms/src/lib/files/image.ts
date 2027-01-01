import { FilesService, tryCatch } from '@aiqadam/qadams-framework';
import { Credentials, MayanError, mayanClient } from '../common/client';
import { transfer } from './transfer';

export async function saveImage({
  auth,
  path,
  files,
  base,
}: {
  auth: Credentials;
  path: string;
  files: FilesService;
  base: string;
}) {
  const data = await render({ auth, path });
  return transfer.save({ files, data, name: `${base}.${extension(data)}` });
}

// On 4.12.2, OCR can hold the page cache lock while the image stream
// opens, yielding HTTP 500. Only this read gets a short retry window.
async function render({ auth, path }: { auth: Credentials; path: string }) {
  const deadline = Date.now() + 120000;
  for (let attempt = 0; ; attempt++) {
    const { data, error } = await tryCatch(() =>
      mayanClient.request<Buffer>({
        auth,
        path,
        options: {
          binary: true,
          timeout: Math.max(1, deadline - Date.now()),
        },
      })
    );
    if (!error) return data;
    const delay = 1000 * (attempt + 1);
    if (
      !(error instanceof MayanError) ||
      error.status !== 500 ||
      attempt >= 2 ||
      Date.now() + delay >= deadline
    ) {
      throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

function extension(bytes: Buffer) {
  const signature = bytes.toString('hex', 0, 12);
  if (signature.startsWith('89504e470d0a1a0a')) return 'png';
  if (signature.startsWith('ffd8ff')) return 'jpg';
  if (signature.startsWith('47494638')) return 'gif';
  if (signature.startsWith('52494646') && signature.endsWith('57454250')) return 'webp';
  if (signature.startsWith('49492a00') || signature.startsWith('4d4d002a')) return 'tiff';
  throw new Error('Mayan did not return a supported image.');
}
