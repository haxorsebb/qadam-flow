import { adminOperations } from './admin';
import { customApiCall } from './custom';
import { documentOperations } from './documents';
import { catalog } from './operation';
import { organizationOperations } from './organization';
import { searchActions } from './search';
import { eventOperations, workflowOperations } from './workflows';

export const operations = [
  ...documentOperations,
  ...organizationOperations,
  ...workflowOperations,
  ...eventOperations,
  ...adminOperations,
];
export const actions = [...searchActions, ...operations.map(catalog.actionFor), customApiCall];
