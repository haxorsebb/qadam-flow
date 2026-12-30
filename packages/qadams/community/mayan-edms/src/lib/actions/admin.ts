import { Property, tryCatch } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { request } from '../common/client';
import { picker } from '../common/props';
import { count, flag, get, list, operation, resource, text } from './operation';

const acl = 'objects/documents/document/{documentId}/acls/';
const entries = acl + '{aclId}/permissions/';
const group = 'groups/{groupId}/users/';
const role = 'roles/{roleId}/';
const permission = {
  permission: Property.Dropdown({
    displayName: 'Permission',
    description:
      'Search by key or name. A dynamic value must be a permission key including its namespace.',
    required: true,
    auth: mayanAuth,
    refreshOnSearch: true,
    refreshers: [],
    options: async ({ auth }, ctx) => {
      if (!auth) return { disabled: true, options: [], placeholder: 'Connect to Mayan first.' };
      const term = ctx.searchValue?.toLowerCase() ?? '';
      const { data, error } = await tryCatch(async () => {
        const matches = [];
        for (let page = 1; page <= 10; page++) {
          const result = await request<{
            results: { pk: string; label: string }[];
            next: string | null;
          }>(auth.props, 'permissions/', { query: { page, page_size: 100 } });
          for (const row of result.results) {
            const label = row.label + ' (' + row.pk + ')';
            if (label.toLowerCase().includes(term)) matches.push({ label, value: row.pk });
            if (matches.length >= 50) return matches;
          }
          if (!result.next) break;
        }
        return matches;
      });
      if (error)
        return { disabled: true, options: [], placeholder: 'Could not read the permission list.' };
      return { options: data };
    },
  }),
};
const member = { user: picker('User', 'users/') };
const roleGroup = { group: picker('Group', 'groups/') };
const label = text('Label');
const enabled = flag('Enabled');

export const adminOperations = [
  ...resource({ name: 'role', label: 'Role', path: 'roles/', key: 'roleId', fields: { label } }),
  ...resource({
    name: 'group',
    label: 'Group',
    path: 'groups/',
    key: 'groupId',
    fields: { name: text('Group name') },
  }),
  ...resource({
    name: 'user',
    label: 'User',
    path: 'users/',
    key: 'userId',
    fields: {
      username: text('Username'),
      email: text('Email', false),
      first_name: text('First name', false),
      last_name: text('Last name', false),
    },
  }),
  list('user_groups', 'User Groups', 'users/{userId}/groups/'),
  list('group_users', 'Group Members', group),
  operation('add_group_member', 'Add Group Member', 'POST', group + 'add/', member),
  operation('remove_group_member', 'Remove Group Member', 'POST', group + 'remove/', member),
  list('role_groups', 'Groups in Role', role + 'groups/'),
  operation('assign_role', 'Assign Role to Group', 'POST', role + 'groups/add/', roleGroup),
  operation('unassign_role', 'Remove Role from Group', 'POST', role + 'groups/remove/', roleGroup),
  list('permissions', 'Permissions', 'permissions/'),
  list('role_permissions', 'Role Permissions', role + 'permissions/'),
  operation(
    'add_role_permission',
    'Grant Role Permission',
    'POST',
    role + 'permissions/add/',
    permission
  ),
  operation(
    'remove_role_permission',
    'Revoke Role Permission',
    'POST',
    role + 'permissions/remove/',
    permission
  ),
  list('acls', 'Document Access Rules', acl),
  get('acl', 'Document Access Rule', acl + '{aclId}/'),
  operation('create_acl', 'Create Document Access Rule', 'POST', acl, {
    role_id: picker('Role', 'roles/'),
  }),
  operation('delete_acl', 'Delete Document Access Rule', 'DELETE', acl + '{aclId}/'),
  list('acl_permissions', 'Access Rule Permissions', entries),
  operation('add_acl_permission', 'Grant Document Permission', 'POST', entries + 'add/', permission),
  operation(
    'remove_acl_permission',
    'Revoke Document Permission',
    'POST',
    entries + 'remove/',
    permission
  ),
  ...resource({
    name: 'source',
    label: 'Source',
    path: 'sources/',
    key: 'sourceId',
    fields: { label, enabled, backend_path: text('Source backend path') },
    editable: { label, enabled },
  }),
  list('source_actions', 'Source Actions', 'sources/{sourceId}/actions/'),
  ...resource({
    name: 'sequence',
    label: 'Sequence',
    path: 'sequences/',
    key: 'sequenceId',
    readOnly: true,
  }),
  operation(
    'next_sequence_value',
    'Allocate Sequence Values',
    'POST',
    'sequences/{sequenceId}/value/next/',
    { count: count('Number of values', false) }
  ),
  ...resource({
    name: 'announcement',
    label: 'Announcement',
    path: 'announcements/',
    key: 'announcementId',
    fields: { label, enabled, text: Property.LongText({ displayName: 'Text', required: true }) },
  }),
  list('keys', 'Signing Keys', 'keys/'),
  list('mailing_profiles', 'Mailing Profiles', 'mailing_profiles/'),
  list('content_types', 'Content Types', 'content_types/'),
  list('login_attempts', 'Login Attempts', 'login_attempts/'),
  get('server_info', 'Server Information', 'project/'),
].map((op) => ({ ...op, admin: true, displayName: 'Admin · ' + op.displayName }));
