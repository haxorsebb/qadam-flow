import { mayanEvent } from './mayan-event';
import { metadataOrTagChanged } from './metadata-or-tag-changed';
import { newDocument } from './new-document';
import { newFile } from './new-file';
import { workflowTransition } from './workflow-transition';

export const triggers = [newDocument, newFile, metadataOrTagChanged, workflowTransition, mayanEvent];
