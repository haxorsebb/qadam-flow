import { Property, tryCatch } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { mayanClient } from '../common/client';
import { mayanProps } from '../common/props';
import { catalog } from './operation';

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
          const result = await mayanClient.request<{
            results: { pk: string; label: string }[];
            next: string | null;
          }>({ auth: auth.props, path: 'permissions/', options: { query: { page, page_size: 100 } } });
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
const member = { user: mayanProps.picker({ label: 'User', path: 'users/' }) };
const roleGroup = { group: mayanProps.picker({ label: 'Group', path: 'groups/' }) };
const label = catalog.text({ displayName: 'Label' });
const enabled = catalog.flag({ displayName: 'Enabled' });

export const adminOperations = [
  ...catalog.resource({ name: 'role', label: 'Role', path: 'roles/', key: 'roleId', fields: { label } }),
  ...catalog.resource({
    name: 'group',
    label: 'Group',
    path: 'groups/',
    key: 'groupId',
    fields: { name: catalog.text({ displayName: 'Group name' }) },
  }),
  ...catalog.resource({
    name: 'user',
    label: 'User',
    path: 'users/',
    key: 'userId',
    fields: {
      username: catalog.text({ displayName: 'Username' }),
      email: catalog.text({ displayName: 'Email', required: false }),
      first_name: catalog.text({ displayName: 'First name', required: false }),
      last_name: catalog.text({ displayName: 'Last name', required: false }),
    },
  }),
  catalog.list({ name: 'user_groups', displayName: 'User Groups', path: 'users/{userId}/groups/' }),
  catalog.list({ name: 'group_users', displayName: 'Group Members', path: group }),
  catalog.operation({
    name: 'add_group_member',
    displayName: 'Add Group Member',
    method: 'POST',
    path: group + 'add/',
    fields: member,
  }),
  catalog.operation({
    name: 'remove_group_member',
    displayName: 'Remove Group Member',
    method: 'POST',
    path: group + 'remove/',
    fields: member,
  }),
  catalog.list({ name: 'role_groups', displayName: 'Groups in Role', path: role + 'groups/' }),
  catalog.operation({
    name: 'assign_role',
    displayName: 'Assign Role to Group',
    method: 'POST',
    path: role + 'groups/add/',
    fields: roleGroup,
  }),
  catalog.operation({
    name: 'unassign_role',
    displayName: 'Remove Role from Group',
    method: 'POST',
    path: role + 'groups/remove/',
    fields: roleGroup,
  }),
  catalog.list({ name: 'permissions', displayName: 'Permissions', path: 'permissions/' }),
  catalog.list({
    name: 'role_permissions',
    displayName: 'Role Permissions',
    path: role + 'permissions/',
  }),
  catalog.operation({
    name: 'add_role_permission',
    displayName: 'Grant Role Permission',
    method: 'POST',
    path: role + 'permissions/add/',
    fields: permission,
  }),
  catalog.operation({
    name: 'remove_role_permission',
    displayName: 'Revoke Role Permission',
    method: 'POST',
    path: role + 'permissions/remove/',
    fields: permission,
  }),
  catalog.list({ name: 'acls', displayName: 'Document Access Rules', path: acl }),
  catalog.get({ name: 'acl', displayName: 'Document Access Rule', path: acl + '{aclId}/' }),
  catalog.operation({
    name: 'create_acl',
    displayName: 'Create Document Access Rule',
    method: 'POST',
    path: acl,
    fields: {
      role_id: mayanProps.picker({ label: 'Role', path: 'roles/' }),
    },
  }),
  catalog.operation({
    name: 'delete_acl',
    displayName: 'Delete Document Access Rule',
    method: 'DELETE',
    path: acl + '{aclId}/',
  }),
  catalog.list({ name: 'acl_permissions', displayName: 'Access Rule Permissions', path: entries }),
  catalog.operation({
    name: 'add_acl_permission',
    displayName: 'Grant Document Permission',
    method: 'POST',
    path: entries + 'add/',
    fields: permission,
  }),
  catalog.operation({
    name: 'remove_acl_permission',
    displayName: 'Revoke Document Permission',
    method: 'POST',
    path: entries + 'remove/',
    fields: permission,
  }),
  ...catalog.resource({
    name: 'source',
    label: 'Source',
    path: 'sources/',
    key: 'sourceId',
    fields: { label, enabled, backend_path: catalog.text({ displayName: 'Source backend path' }) },
    editable: { label, enabled },
  }),
  catalog.list({
    name: 'source_actions',
    displayName: 'Source Actions',
    path: 'sources/{sourceId}/actions/',
  }),
  ...catalog.resource({
    name: 'sequence',
    label: 'Sequence',
    path: 'sequences/',
    key: 'sequenceId',
    readOnly: true,
  }),
  catalog.operation({
    name: 'next_sequence_value',
    displayName: 'Allocate Sequence Values',
    method: 'POST',
    path: 'sequences/{sequenceId}/value/next/',
    fields: { count: catalog.count({ displayName: 'Number of values', required: false }) },
  }),
  ...catalog.resource({
    name: 'announcement',
    label: 'Announcement',
    path: 'announcements/',
    key: 'announcementId',
    fields: { label, enabled, text: Property.LongText({ displayName: 'Text', required: true }) },
  }),
  catalog.list({ name: 'keys', displayName: 'Signing Keys', path: 'keys/' }),
  catalog.list({ name: 'mailing_profiles', displayName: 'Mailing Profiles', path: 'mailing_profiles/' }),
  catalog.list({ name: 'content_types', displayName: 'Content Types', path: 'content_types/' }),
  catalog.list({ name: 'login_attempts', displayName: 'Login Attempts', path: 'login_attempts/' }),
  catalog.get({ name: 'server_info', displayName: 'Server Information', path: 'project/' }),
].map((op) => ({ ...op, admin: true, displayName: 'Admin · ' + op.displayName }));
