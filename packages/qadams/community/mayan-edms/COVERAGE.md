# Mayan EDMS 4.12.2 API coverage

The reference is the stock OpenAPI 3 document from `/api/swagger.json`. The table lists every documented method and path, relative to `/api/v4/`. The 233 paths have 409 operations. Of those, 229 have a named step or connection check, 158 use the JSON custom action, and 22 have an explicit exclusion.

- **Live** identifies 129 routes that returned successful responses from a stock test instance. The tests exercise selected parameters and accounts. **Unit** covers routing or transport with synthetic responses. **Schema** indicates a documented JSON operation, without a claim of live compatibility.
- **Permission** lists static view, parent and object permission declarations from the installed Mayan URL handlers. **Context** means that the view or its serializer determines access, for example by ownership, action or related object. Check the effective role and object ACLs. A visible object can still require additional permissions for writes.
- Named object actions target documents. Search actions target `documents.documentsearchresult`. The source execute mapping covers the two interactive file upload actions. Use Custom API Call for other JSON variants and optional fields that are absent from named forms. Use Mayan administration for secrets and backend configuration.
- Document parsing reads the stored text. Configure automatic parsing by document type. This schema has no one-off parsing submission route or API for managing subscriptions. No compatibility claim covers other releases.

| Method | Resource | Action or reason | Permission | Evidence |
| --- | --- | --- | --- | --- |
| GET | `announcements/` | `list_announcements` | announcements.announcement_view | Live |
| POST | `announcements/` | `create_announcement` | announcements.announcement_create | Unit |
| GET | `announcements/{announcement_id}/` | `get_announcement` | announcements.announcement_view | Unit |
| PUT | `announcements/{announcement_id}/` | Custom API Call | announcements.announcement_edit | Schema |
| PATCH | `announcements/{announcement_id}/` | `update_announcement` | announcements.announcement_edit | Unit |
| DELETE | `announcements/{announcement_id}/` | `delete_announcement` | announcements.announcement_delete | Unit |
| GET | `app_image_errors/` | Custom API Call | Context | Schema |
| GET | `app_image_errors/{app_image_error_name}/` | Custom API Call | Context | Schema |
| GET | `app_image_errors/{app_image_error_name}/image/` | Excluded · No binary adapter for this image | Context | — |
| GET | `assets/` | Custom API Call | converter.asset_view | Schema |
| POST | `assets/` | Excluded · Asset multipart upload | converter.asset_create | — |
| GET | `assets/{asset_id}/` | Custom API Call | converter.asset_view | Schema |
| PUT | `assets/{asset_id}/` | Excluded · Asset multipart upload | converter.asset_edit | — |
| PATCH | `assets/{asset_id}/` | Custom API Call | converter.asset_edit | Schema |
| DELETE | `assets/{asset_id}/` | Custom API Call | converter.asset_delete | Schema |
| GET | `assets/{asset_id}/image/` | Excluded · No binary adapter for this image | converter.asset_view | — |
| POST | `auth/token/obtain/` | Excluded · Provision outside the flow | Context | — |
| POST | `batch_requests/` | Excluded · Nested operations bypass step safeguards | Context | — |
| GET | `cabinets/` | `list_cabinets` | cabinets.cabinet_view | Live |
| POST | `cabinets/` | `create_cabinet` | cabinets.cabinet_create | Unit |
| GET | `cabinets/{cabinet_id}/` | `get_cabinet` | cabinets.cabinet_view | Live |
| PUT | `cabinets/{cabinet_id}/` | Custom API Call | cabinets.cabinet_edit | Schema |
| PATCH | `cabinets/{cabinet_id}/` | `update_cabinet` | cabinets.cabinet_edit | Unit |
| DELETE | `cabinets/{cabinet_id}/` | `delete_cabinet` | cabinets.cabinet_delete | Unit |
| GET | `cabinets/{cabinet_id}/documents/` | `list_cabinet_documents` | cabinets.cabinet_view, documents.document_view | Live |
| POST | `cabinets/{cabinet_id}/documents/add/` | `add_to_cabinet` | cabinets.cabinet_add_document | Live |
| POST | `cabinets/{cabinet_id}/documents/remove/` | `remove_from_cabinet` | cabinets.cabinet_remove_document | Live |
| GET | `checkouts/` | `list_checkouts` | Context | Live |
| POST | `checkouts/` | `check_out` | Context | Live |
| GET | `checkouts/{checkout_id}/checkout_info/` | Custom API Call | Context | Schema |
| DELETE | `checkouts/{checkout_id}/checkout_info/` | Custom API Call | Context | Schema |
| GET | `content_types/` | `list_content_types` | Context | Live |
| GET | `content_types/{content_type_id}/` | Custom API Call | Context | Schema |
| GET | `credentials/` | Excluded · Secret management belongs in Mayan | credentials.credential_view | — |
| POST | `credentials/` | Excluded · Secret management belongs in Mayan | credentials.credential_create | — |
| GET | `credentials/{credential_id}/` | Excluded · Secret management belongs in Mayan | credentials.credential_view | — |
| PUT | `credentials/{credential_id}/` | Excluded · Secret management belongs in Mayan | credentials.credential_edit | — |
| PATCH | `credentials/{credential_id}/` | Excluded · Secret management belongs in Mayan | credentials.credential_edit | — |
| DELETE | `credentials/{credential_id}/` | Excluded · Secret management belongs in Mayan | credentials.credential_delete | — |
| GET | `document_file_actions/` | Custom API Call | Context | Schema |
| GET | `document_types/` | `list_document_types` | documents_types.document_type_view | Live |
| POST | `document_types/` | `create_document_type` | documents_types.document_type_create | Unit |
| GET | `document_types/{document_type_id}/` | `get_document_type` | documents_types.document_type_view | Live |
| PUT | `document_types/{document_type_id}/` | Custom API Call | documents_types.document_type_edit | Schema |
| PATCH | `document_types/{document_type_id}/` | `update_document_type` | documents_types.document_type_edit | Unit |
| DELETE | `document_types/{document_type_id}/` | `delete_document_type` | documents_types.document_type_delete | Unit |
| GET | `document_types/{document_type_id}/documents/` | `list_type_documents` | documents.document_view, documents_types.document_type_view | Live |
| GET | `document_types/{document_type_id}/file_metadata/drivers/` | Custom API Call | Context | Schema |
| GET | `document_types/{document_type_id}/file_metadata/drivers/{driver_id}/` | Custom API Call | file_metadata.file_metadata_document_type_setup | Schema |
| PUT | `document_types/{document_type_id}/file_metadata/drivers/{driver_id}/` | Custom API Call | file_metadata.file_metadata_document_type_setup | Schema |
| PATCH | `document_types/{document_type_id}/file_metadata/drivers/{driver_id}/` | Custom API Call | file_metadata.file_metadata_document_type_setup | Schema |
| GET | `document_types/{document_type_id}/metadata_types/` | `list_type_metadata` | documents_types.document_type_view | Live |
| POST | `document_types/{document_type_id}/metadata_types/` | `assign_metadata_type` | documents_types.document_type_edit | Unit |
| GET | `document_types/{document_type_id}/metadata_types/{metadata_type_id}/` | Custom API Call | documents_types.document_type_view | Schema |
| PUT | `document_types/{document_type_id}/metadata_types/{metadata_type_id}/` | Custom API Call | documents_types.document_type_edit | Schema |
| PATCH | `document_types/{document_type_id}/metadata_types/{metadata_type_id}/` | Custom API Call | documents_types.document_type_edit | Schema |
| DELETE | `document_types/{document_type_id}/metadata_types/{metadata_type_id}/` | `unassign_metadata_type` | documents_types.document_type_edit | Unit |
| GET | `document_types/{document_type_id}/ocr/settings/` | `get_ocr_settings` | ocr.ocr_document_type_setup | Live |
| PUT | `document_types/{document_type_id}/ocr/settings/` | Custom API Call | ocr.ocr_document_type_setup | Schema |
| PATCH | `document_types/{document_type_id}/ocr/settings/` | `configure_ocr` | ocr.ocr_document_type_setup | Unit |
| GET | `document_types/{document_type_id}/parsing/settings/` | `get_parsing_settings` | document_parsing.document_type_setup | Live |
| PUT | `document_types/{document_type_id}/parsing/settings/` | Custom API Call | document_parsing.document_type_setup | Schema |
| PATCH | `document_types/{document_type_id}/parsing/settings/` | `configure_parsing` | document_parsing.document_type_setup | Unit |
| GET | `document_types/{document_type_id}/quick_labels/` | Custom API Call | Context | Schema |
| POST | `document_types/{document_type_id}/quick_labels/` | Custom API Call | Context | Schema |
| GET | `document_types/{document_type_id}/quick_labels/{document_type_quick_label_id}/` | Custom API Call | documents_types.document_type_view | Schema |
| PUT | `document_types/{document_type_id}/quick_labels/{document_type_quick_label_id}/` | Custom API Call | documents_types.document_type_edit | Schema |
| PATCH | `document_types/{document_type_id}/quick_labels/{document_type_quick_label_id}/` | Custom API Call | documents_types.document_type_edit | Schema |
| DELETE | `document_types/{document_type_id}/quick_labels/{document_type_quick_label_id}/` | Custom API Call | documents_types.document_type_edit | Schema |
| GET | `document_version_modification_backends/` | Custom API Call | Context | Schema |
| GET | `documents/` | `list_documents` | documents.document_view | Live |
| POST | `documents/` | `create_document` | documents.document_create | Live |
| GET | `documents/{document_id}/` | `get_document` | documents.document_view | Live |
| PUT | `documents/{document_id}/` | Custom API Call | documents.document_properties_edit | Schema |
| PATCH | `documents/{document_id}/` | `update_document` | documents.document_properties_edit | Live |
| DELETE | `documents/{document_id}/` | `trash_document` | documents.document_trash | Live |
| GET | `documents/{document_id}/cabinets/` | `list_document_cabinets` | cabinets.cabinet_view | Live |
| GET | `documents/{document_id}/checkout/` | `get_checkout` | checkouts.checkout_detail_view | Live |
| DELETE | `documents/{document_id}/checkout/` | `check_in` | Context | Live |
| GET | `documents/{document_id}/comments/` | `list_comments` | comments.comment_view | Live |
| POST | `documents/{document_id}/comments/` | `create_comment` | comments.comment_create | Live |
| GET | `documents/{document_id}/comments/{comment_id}/` | `get_comment` | comments.comment_view | Live |
| PUT | `documents/{document_id}/comments/{comment_id}/` | Custom API Call | comments.comment_edit | Schema |
| PATCH | `documents/{document_id}/comments/{comment_id}/` | `update_comment` | comments.comment_edit | Unit |
| DELETE | `documents/{document_id}/comments/{comment_id}/` | `delete_comment` | comments.comment_delete | Unit |
| GET | `documents/{document_id}/duplicates/` | `list_duplicates` | documents.document_view | Live |
| GET | `documents/{document_id}/files/` | `list_files` | documents.document_file_view | Live |
| POST | `documents/{document_id}/files/` | Excluded · Use upload_document_file via a source | Context | — |
| GET | `documents/{document_id}/files/{document_file_id}/` | `get_file` | documents.document_file_view | Live |
| PUT | `documents/{document_id}/files/{document_file_id}/` | Custom API Call | documents.document_file_edit | Schema |
| PATCH | `documents/{document_id}/files/{document_file_id}/` | `update_file` | documents.document_file_edit | Unit |
| DELETE | `documents/{document_id}/files/{document_file_id}/` | `delete_file` | documents.document_file_delete | Unit |
| GET | `documents/{document_id}/files/{document_file_id}/download/` | `download_document_file` | document_downloads.document_file_download | Live |
| GET | `documents/{document_id}/files/{document_file_id}/file_metadata/drivers/` | `list_file_metadata_drivers` | Context | Live |
| GET | `documents/{document_id}/files/{document_file_id}/file_metadata/drivers/{driver_id}/` | Custom API Call | Context | Schema |
| GET | `documents/{document_id}/files/{document_file_id}/file_metadata/drivers/{driver_id}/entries/` | `list_file_metadata_entries` | Context | Unit |
| GET | `documents/{document_id}/files/{document_file_id}/file_metadata/drivers/{driver_id}/entries/{entry_id}/` | Custom API Call | Context | Schema |
| POST | `documents/{document_id}/files/{document_file_id}/file_metadata/submit/` | `extract_file_metadata` | file_metadata.file_metadata_submit | Unit |
| GET | `documents/{document_id}/files/{document_file_id}/pages/` | `list_file_pages` | Context | Live |
| GET | `documents/{document_id}/files/{document_file_id}/pages/{document_file_page_id}/` | `get_file_page` | documents.document_file_view | Live |
| GET | `documents/{document_id}/files/{document_file_id}/pages/{document_file_page_id}/content/` | `get_parsed_text` | document_parsing.content_view | Live |
| GET | `documents/{document_id}/files/{document_file_id}/pages/{document_file_page_id}/image/` | `download_file_page_image` | documents.document_file_view | Live |
| GET | `documents/{document_id}/files/{document_file_id}/signatures/detached/` | `list_detached_signatures` | document_signatures.document_version_signature_view | Live |
| GET | `documents/{document_id}/files/{document_file_id}/signatures/detached/{detached_signature_id}/` | Custom API Call | document_signatures.document_version_signature_view | Schema |
| DELETE | `documents/{document_id}/files/{document_file_id}/signatures/detached/{detached_signature_id}/` | `delete_detached_signature` | document_signatures.document_version_signature_delete | Unit |
| POST | `documents/{document_id}/files/{document_file_id}/signatures/detached/sign/` | `sign_detached` | document_signatures.document_version_sign_detached | Unit |
| POST | `documents/{document_id}/files/{document_file_id}/signatures/detached/upload/` | `upload_detached_signature` | document_signatures.document_version_signature_upload | Live |
| GET | `documents/{document_id}/files/{document_file_id}/signatures/embedded/` | `list_embedded_signatures` | document_signatures.document_version_signature_view | Live |
| GET | `documents/{document_id}/files/{document_file_id}/signatures/embedded/{embedded_signature_id}/` | Custom API Call | document_signatures.document_version_signature_view | Schema |
| POST | `documents/{document_id}/files/{document_file_id}/signatures/embedded/sign/` | `sign_embedded` | document_signatures.document_version_sign_embedded | Unit |
| GET | `documents/{document_id}/files/{document_file_id}/source_metadata/` | `list_source_metadata` | Context | Live |
| GET | `documents/{document_id}/files/{document_file_id}/source_metadata/{document_file_source_metadata_id}/` | Custom API Call | Context | Schema |
| GET | `documents/{document_id}/indexes/` | `list_document_indexes` | document_indexing.document_index_instance_view | Live |
| GET | `documents/{document_id}/metadata/` | `list_metadata` | metadata.metadata_document_view | Live |
| POST | `documents/{document_id}/metadata/` | `add_metadata` | metadata.metadata_document_add | Live |
| GET | `documents/{document_id}/metadata/{metadata_id}/` | `get_metadata` | metadata.metadata_document_view | Unit |
| PUT | `documents/{document_id}/metadata/{metadata_id}/` | Custom API Call | metadata.metadata_document_edit | Schema |
| PATCH | `documents/{document_id}/metadata/{metadata_id}/` | `update_metadata` | metadata.metadata_document_edit | Live |
| DELETE | `documents/{document_id}/metadata/{metadata_id}/` | `delete_metadata` | metadata.metadata_document_remove | Live |
| POST | `documents/{document_id}/ocr/submit/` | `submit_ocr` | ocr.ocr_document | Unit |
| GET | `documents/{document_id}/resolved_smart_links/` | `list_document_smart_links` | linking.resolved_smart_link_view | Live |
| GET | `documents/{document_id}/resolved_smart_links/{resolved_smart_link_id}/` | Custom API Call | linking.resolved_smart_link_view | Schema |
| GET | `documents/{document_id}/resolved_smart_links/{resolved_smart_link_id}/documents/` | `list_linked_documents` | documents.document_view, linking.resolved_smart_link_view | Unit |
| GET | `documents/{document_id}/resolved_web_links/` | `list_document_web_links` | web_links.web_link_instance_view | Live |
| GET | `documents/{document_id}/resolved_web_links/{resolved_web_link_id}/` | Custom API Call | web_links.web_link_instance_view | Schema |
| GET | `documents/{document_id}/resolved_web_links/{resolved_web_link_id}/navigate/` | Excluded · Redirects refused | web_links.web_link_instance_view | — |
| GET | `documents/{document_id}/signature_captures/` | `list_signature_captures` | signature_captures.signature_capture_view | Live |
| POST | `documents/{document_id}/signature_captures/` | Custom API Call | signature_captures.signature_capture_create | Schema |
| GET | `documents/{document_id}/signature_captures/{signature_capture_id}/` | Custom API Call | signature_captures.signature_capture_view | Schema |
| PUT | `documents/{document_id}/signature_captures/{signature_capture_id}/` | Custom API Call | signature_captures.signature_capture_edit | Schema |
| PATCH | `documents/{document_id}/signature_captures/{signature_capture_id}/` | Custom API Call | signature_captures.signature_capture_edit | Schema |
| DELETE | `documents/{document_id}/signature_captures/{signature_capture_id}/` | Custom API Call | signature_captures.signature_capture_delete | Schema |
| GET | `documents/{document_id}/signature_captures/{signature_capture_id}/image/` | `download_signature_image` | signature_captures.signature_capture_view | Live |
| GET | `documents/{document_id}/tags/` | `list_document_tags` | tags.tag_view | Live |
| POST | `documents/{document_id}/tags/attach/` | `attach_tag` | tags.tag_attach | Live |
| POST | `documents/{document_id}/tags/remove/` | `remove_tag` | tags.tag_remove | Live |
| POST | `documents/{document_id}/type/change/` | `change_document_type` | documents.document_change_type | Unit |
| GET | `documents/{document_id}/versions/` | `list_versions` | documents.document_version_view | Live |
| POST | `documents/{document_id}/versions/` | `create_version` | Context | Unit |
| GET | `documents/{document_id}/versions/{document_version_id}/` | `get_version` | documents.document_version_view | Live |
| PUT | `documents/{document_id}/versions/{document_version_id}/` | Custom API Call | documents.document_version_edit | Schema |
| PATCH | `documents/{document_id}/versions/{document_version_id}/` | `update_version` | documents.document_version_edit | Unit |
| DELETE | `documents/{document_id}/versions/{document_version_id}/` | `delete_version` | documents.document_version_delete | Unit |
| POST | `documents/{document_id}/versions/{document_version_id}/export/` | `export_document_version` | document_exports.document_version_export | Live |
| POST | `documents/{document_id}/versions/{document_version_id}/modify/` | Custom API Call | documents.document_version_edit | Schema |
| POST | `documents/{document_id}/versions/{document_version_id}/ocr/submit/` | `submit_version_ocr` | ocr.ocr_document | Unit |
| GET | `documents/{document_id}/versions/{document_version_id}/pages/` | `list_version_pages` | Context | Live |
| POST | `documents/{document_id}/versions/{document_version_id}/pages/` | `create_version_page` | Context | Unit |
| GET | `documents/{document_id}/versions/{document_version_id}/pages/{document_version_page_id}/` | `get_version_page` | documents.document_version_view | Live |
| PUT | `documents/{document_id}/versions/{document_version_id}/pages/{document_version_page_id}/` | Custom API Call | documents.document_version_edit | Schema |
| PATCH | `documents/{document_id}/versions/{document_version_id}/pages/{document_version_page_id}/` | `update_version_page` | documents.document_version_edit | Unit |
| DELETE | `documents/{document_id}/versions/{document_version_id}/pages/{document_version_page_id}/` | `delete_version_page` | documents.document_version_edit | Unit |
| GET | `documents/{document_id}/versions/{document_version_id}/pages/{document_version_page_id}/image/` | `download_version_page_image` | documents.document_version_view | Live |
| GET | `documents/{document_id}/versions/{document_version_id}/pages/{document_version_page_id}/ocr/` | `get_ocr_text` | ocr.ocr_content_view | Live |
| PUT | `documents/{document_id}/versions/{document_version_id}/pages/{document_version_page_id}/ocr/` | Custom API Call | ocr.ocr_content_edit | Schema |
| PATCH | `documents/{document_id}/versions/{document_version_id}/pages/{document_version_page_id}/ocr/` | `edit_ocr_text` | ocr.ocr_content_edit | Unit |
| GET | `documents/{document_id}/workflow_instances/` | `list_workflow_instances` | document_states.workflow_view | Live |
| GET | `documents/{document_id}/workflow_instances/{workflow_instance_id}/` | `get_workflow_instance` | document_states.workflow_view | Unit |
| DELETE | `documents/{document_id}/workflow_instances/{workflow_instance_id}/` | `delete_workflow_instance` | document_states.workflow_instance_delete | Unit |
| GET | `documents/{document_id}/workflow_instances/{workflow_instance_id}/log_entries/` | `list_workflow_history` | document_states.workflow_view | Live |
| POST | `documents/{document_id}/workflow_instances/{workflow_instance_id}/log_entries/` | `transition_workflow` | document_states.workflow_transition | Live |
| GET | `documents/{document_id}/workflow_instances/{workflow_instance_id}/log_entries/{workflow_instance_log_entry_id}/` | `get_workflow_log_entry` | document_states.workflow_view | Unit |
| GET | `documents/{document_id}/workflow_instances/{workflow_instance_id}/log_entries/transitions/` | `list_transitions` | document_states.workflow_view | Live |
| POST | `documents/{document_id}/workflow_instances/launch/` | `launch_workflow` | document_states.workflow_tools | Live |
| GET | `documents/accessed/` | Custom API Call | documents.document_view | Schema |
| GET | `documents/created/` | Custom API Call | documents.document_view | Schema |
| GET | `documents/duplicated/` | Custom API Call | documents.document_view | Schema |
| GET | `documents/favorites/` | Custom API Call | documents.document_view | Schema |
| POST | `documents/favorites/` | Custom API Call | Context | Schema |
| GET | `documents/favorites/{favorite_document_id}/` | Custom API Call | documents.document_view | Schema |
| DELETE | `documents/favorites/{favorite_document_id}/` | Custom API Call | documents.document_view | Schema |
| POST | `documents/upload/` | Excluded · Deprecated. Use upload_document | Context | — |
| GET | `downloads/` | `list_downloads` | storage.download_file_view | Live |
| GET | `downloads/{download_file_id}/` | `get_download` | storage.download_file_view | Unit |
| DELETE | `downloads/{download_file_id}/` | `delete_download` | storage.download_file_delete | Unit |
| GET | `downloads/{download_file_id}/download/` | `download_export` | storage.download_file_download | Live |
| GET | `event_type_namespaces/` | Custom API Call | Context | Schema |
| GET | `event_type_namespaces/{name}/` | Custom API Call | Context | Schema |
| GET | `event_type_namespaces/{name}/event_types/` | Custom API Call | Context | Schema |
| GET | `event_types/` | `list_event_types` | Context | Live |
| GET | `events/` | `list_events` | events.events_view | Live |
| GET | `file_metadata_drivers/` | Custom API Call | smart_settings.permission_settings_view | Schema |
| GET | `file_metadata_drivers/{stored_driver_id}/` | Custom API Call | smart_settings.permission_settings_view | Schema |
| GET | `groups/` | `list_groups` | user_management.group_view | Live |
| POST | `groups/` | `create_group` | user_management.group_create | Unit |
| GET | `groups/{group_id}/` | `get_group` | user_management.group_view | Live |
| PUT | `groups/{group_id}/` | Custom API Call | user_management.group_edit | Schema |
| PATCH | `groups/{group_id}/` | `update_group` | user_management.group_edit | Unit |
| DELETE | `groups/{group_id}/` | `delete_group` | user_management.group_delete | Unit |
| GET | `groups/{group_id}/users/` | `list_group_users` | user_management.group_view, user_management.user_view | Live |
| POST | `groups/{group_id}/users/add/` | `add_group_member` | user_management.group_edit | Unit |
| POST | `groups/{group_id}/users/remove/` | `remove_group_member` | user_management.group_edit | Unit |
| GET | `index_instances/` | `list_indexes` | document_indexing.document_index_instance_view | Live |
| GET | `index_instances/{index_instance_id}/` | `get_index` | document_indexing.document_index_instance_view | Unit |
| GET | `index_instances/{index_instance_id}/nodes/` | `list_index_nodes` | Context | Unit |
| GET | `index_instances/{index_instance_id}/nodes/{index_instance_node_id}/` | Custom API Call | Context | Schema |
| GET | `index_instances/{index_instance_id}/nodes/{index_instance_node_id}/documents/` | `list_index_documents` | documents.document_view | Unit |
| GET | `index_instances/{index_instance_id}/nodes/{index_instance_node_id}/nodes/` | `list_index_children` | Context | Unit |
| GET | `index_templates/` | `list_index_templates` | document_indexing.document_index_view | Live |
| POST | `index_templates/` | `create_index_template` | document_indexing.document_index_create | Unit |
| GET | `index_templates/{index_template_id}/` | `get_index_template` | document_indexing.document_index_view | Unit |
| PUT | `index_templates/{index_template_id}/` | Custom API Call | document_indexing.document_index_edit | Schema |
| PATCH | `index_templates/{index_template_id}/` | `update_index_template` | document_indexing.document_index_edit | Unit |
| DELETE | `index_templates/{index_template_id}/` | `delete_index_template` | document_indexing.document_index_delete | Unit |
| GET | `index_templates/{index_template_id}/document_types/` | Custom API Call | document_indexing.document_index_view, documents_types.document_type_view | Schema |
| POST | `index_templates/{index_template_id}/document_types/add/` | Custom API Call | document_indexing.document_index_edit | Schema |
| POST | `index_templates/{index_template_id}/document_types/remove/` | Custom API Call | document_indexing.document_index_edit | Schema |
| GET | `index_templates/{index_template_id}/nodes/` | Custom API Call | Context | Schema |
| POST | `index_templates/{index_template_id}/nodes/` | Custom API Call | Context | Schema |
| GET | `index_templates/{index_template_id}/nodes/{index_template_node_id}/` | Custom API Call | Context | Schema |
| PUT | `index_templates/{index_template_id}/nodes/{index_template_node_id}/` | Custom API Call | Context | Schema |
| PATCH | `index_templates/{index_template_id}/nodes/{index_template_node_id}/` | Custom API Call | Context | Schema |
| DELETE | `index_templates/{index_template_id}/nodes/{index_template_node_id}/` | Custom API Call | Context | Schema |
| POST | `index_templates/{index_template_id}/rebuild/` | Custom API Call | document_indexing.document_rebuild_indexes | Schema |
| POST | `index_templates/{index_template_id}/reset/` | Custom API Call | document_indexing.document_rebuild_indexes | Schema |
| GET | `keys/` | `list_keys` | django_gpg.key_view | Live |
| POST | `keys/` | Excluded · Import keys directly in Mayan | django_gpg.key_upload | — |
| GET | `keys/{key_id}/` | Custom API Call | django_gpg.key_view | Schema |
| DELETE | `keys/{key_id}/` | Custom API Call | django_gpg.key_delete | Schema |
| GET | `login_attempts/` | `list_login_attempts` | authentication_attempts.login_attempt_view | Live |
| GET | `login_attempts/{login_attempt_id}/` | Custom API Call | authentication_attempts.login_attempt_view | Schema |
| GET | `mailing_profiles/` | `list_mailing_profiles` | mailing.mailing_profile_view | Live |
| POST | `mailing_profiles/` | Excluded · Configure backend data directly in Mayan | mailing.mailing_profile_create | — |
| GET | `mailing_profiles/{mailing_profile_id}/` | Custom API Call | mailing.mailing_profile_view | Schema |
| PUT | `mailing_profiles/{mailing_profile_id}/` | Custom API Call | mailing.mailing_profile_edit | Schema |
| PATCH | `mailing_profiles/{mailing_profile_id}/` | Custom API Call | mailing.mailing_profile_edit | Schema |
| DELETE | `mailing_profiles/{mailing_profile_id}/` | Custom API Call | mailing.mailing_profile_delete | Schema |
| GET | `messages/` | Custom API Call | messaging.message_view | Schema |
| POST | `messages/` | Custom API Call | messaging.message_create | Schema |
| GET | `messages/{message_id}/` | Custom API Call | messaging.message_view | Schema |
| PUT | `messages/{message_id}/` | Custom API Call | messaging.message_edit | Schema |
| PATCH | `messages/{message_id}/` | Custom API Call | messaging.message_edit | Schema |
| DELETE | `messages/{message_id}/` | Custom API Call | messaging.message_delete | Schema |
| GET | `metadata_types/` | `list_metadata_types` | metadata_setup.metadata_type_view | Live |
| POST | `metadata_types/` | `create_metadata_type` | metadata_setup.metadata_type_create | Unit |
| GET | `metadata_types/{metadata_type_id}/` | `get_metadata_type` | metadata_setup.metadata_type_view | Live |
| PUT | `metadata_types/{metadata_type_id}/` | Custom API Call | metadata_setup.metadata_type_edit | Schema |
| PATCH | `metadata_types/{metadata_type_id}/` | `update_metadata_type` | metadata_setup.metadata_type_edit | Unit |
| DELETE | `metadata_types/{metadata_type_id}/` | `delete_metadata_type` | metadata_setup.metadata_type_delete | Unit |
| GET | `notifications/` | `list_notifications` | Context | Live |
| GET | `notifications/{notification_id}/` | `get_notification` | Context | Unit |
| PUT | `notifications/{notification_id}/` | Custom API Call | Context | Schema |
| PATCH | `notifications/{notification_id}/` | `mark_notification` | Context | Unit |
| DELETE | `notifications/{notification_id}/` | `delete_notification` | Context | Unit |
| GET | `objects/{app_label}/{model_name}/{object_id}/acls/` | `list_acls` | acls.acl_view | Live |
| POST | `objects/{app_label}/{model_name}/{object_id}/acls/` | `create_acl` | acls.acl_edit | Live |
| GET | `objects/{app_label}/{model_name}/{object_id}/acls/{acl_id}/` | `get_acl` | acls.acl_view | Unit |
| DELETE | `objects/{app_label}/{model_name}/{object_id}/acls/{acl_id}/` | `delete_acl` | acls.acl_edit | Unit |
| GET | `objects/{app_label}/{model_name}/{object_id}/acls/{acl_id}/permissions/` | `list_acl_permissions` | acls.acl_view | Unit |
| POST | `objects/{app_label}/{model_name}/{object_id}/acls/{acl_id}/permissions/` | Custom API Call | acls.acl_edit | Schema |
| POST | `objects/{app_label}/{model_name}/{object_id}/acls/{acl_id}/permissions/add/` | `add_acl_permission` | acls.acl_edit | Live |
| POST | `objects/{app_label}/{model_name}/{object_id}/acls/{acl_id}/permissions/remove/` | `remove_acl_permission` | acls.acl_edit | Live |
| GET | `objects/{app_label}/{model_name}/{object_id}/errors/` | Custom API Call | logging.error_log_view | Schema |
| GET | `objects/{app_label}/{model_name}/{object_id}/errors/{error_log_partition_entry_id}/` | Custom API Call | logging.error_log_view | Schema |
| DELETE | `objects/{app_label}/{model_name}/{object_id}/errors/{error_log_partition_entry_id}/` | Custom API Call | logging.error_log_delete | Schema |
| GET | `objects/{app_label}/{model_name}/{object_id}/events/` | `list_document_events` | events.events_view | Live |
| GET | `objects/{app_label}/{model_name}/{object_id}/image/` | Excluded · No binary adapter for this image | Context | — |
| POST | `objects/{app_label}/{model_name}/{object_id}/mailing/attachment/` | `email_document_attachment` | Context | Unit |
| POST | `objects/{app_label}/{model_name}/{object_id}/mailing/link/` | `email_document_link` | Context | Unit |
| POST | `objects/{app_label}/{model_name}/{object_id}/sandbox/` | Custom API Call | templating.template_sandbox | Schema |
| GET | `objects/{app_label}/{model_name}/permissions/` | Custom API Call | Context | Schema |
| GET | `permissions/` | `list_permissions` | Context | Live |
| GET | `project/` | `get_server_info` | Context | Live |
| GET | `roles/` | `list_roles` | permissions.role_view | Live |
| POST | `roles/` | `create_role` | permissions.role_create | Unit |
| GET | `roles/{role_id}/` | `get_role` | permissions.role_view | Live |
| PUT | `roles/{role_id}/` | Custom API Call | permissions.role_edit | Schema |
| PATCH | `roles/{role_id}/` | `update_role` | permissions.role_edit | Unit |
| DELETE | `roles/{role_id}/` | `delete_role` | permissions.role_delete | Unit |
| GET | `roles/{role_id}/groups/` | `list_role_groups` | permissions.role_view, user_management.group_view | Live |
| POST | `roles/{role_id}/groups/add/` | `assign_role` | permissions.role_edit | Unit |
| POST | `roles/{role_id}/groups/remove/` | `unassign_role` | permissions.role_edit | Unit |
| GET | `roles/{role_id}/permissions/` | `list_role_permissions` | permissions.role_view | Live |
| POST | `roles/{role_id}/permissions/add/` | `add_role_permission` | permissions.role_edit | Unit |
| POST | `roles/{role_id}/permissions/remove/` | `remove_role_permission` | permissions.role_edit | Unit |
| GET | `saved_resultsets/` | `list_saved_searches` | search.saved_resultset_view | Live |
| GET | `saved_resultsets/{saved_resultset_id}/` | `get_saved_search` | search.saved_resultset_view | Unit |
| DELETE | `saved_resultsets/{saved_resultset_id}/` | `delete_saved_search` | search.saved_resultset_delete | Live |
| GET | `saved_resultsets/{saved_resultset_id}/results/` | `list_saved_results` | search.saved_resultset_view | Live |
| POST | `saved_resultsets/{search_model_pk}/` | `save_search_results` | Context | Live |
| GET | `search/{search_model_pk}/` | `search_documents` | Context | Live |
| GET | `search/advanced/{search_model_pk}/` | `advanced_search` | Context | Live |
| GET | `search_models/` | `list_search_models` | Context | Live |
| GET | `search_models/{search_model_pk}/` | `get_document_search_fields` | Context | Live |
| GET | `sequences/` | `list_sequences` | sequences.sequence_view | Live |
| POST | `sequences/` | Excluded · Configure backend data directly in Mayan | sequences.sequence_create | — |
| GET | `sequences/{sequence_id}/` | `get_sequence` | sequences.sequence_view | Unit |
| PUT | `sequences/{sequence_id}/` | Custom API Call | sequences.sequence_edit | Schema |
| PATCH | `sequences/{sequence_id}/` | Custom API Call | sequences.sequence_edit | Schema |
| DELETE | `sequences/{sequence_id}/` | Custom API Call | sequences.sequence_delete | Schema |
| POST | `sequences/{sequence_id}/value/next/` | `next_sequence_value` | sequences.sequence_use | Unit |
| GET | `server_side_events/stream/` | Excluded · Use polling triggers for events | Context | — |
| GET | `smart_links/` | `list_smart_links` | linking.smart_link_view | Live |
| POST | `smart_links/` | `create_smart_link` | linking.smart_link_create | Unit |
| GET | `smart_links/{smart_link_id}/` | `get_smart_link` | linking.smart_link_view | Unit |
| PUT | `smart_links/{smart_link_id}/` | Custom API Call | linking.smart_link_edit | Schema |
| PATCH | `smart_links/{smart_link_id}/` | `update_smart_link` | linking.smart_link_edit | Unit |
| DELETE | `smart_links/{smart_link_id}/` | `delete_smart_link` | linking.smart_link_delete | Unit |
| GET | `smart_links/{smart_link_id}/conditions/` | Custom API Call | linking.smart_link_view | Schema |
| POST | `smart_links/{smart_link_id}/conditions/` | Custom API Call | linking.smart_link_edit | Schema |
| GET | `smart_links/{smart_link_id}/conditions/{smart_link_condition_id}/` | Custom API Call | linking.smart_link_view | Schema |
| PUT | `smart_links/{smart_link_id}/conditions/{smart_link_condition_id}/` | Custom API Call | linking.smart_link_edit | Schema |
| PATCH | `smart_links/{smart_link_id}/conditions/{smart_link_condition_id}/` | Custom API Call | linking.smart_link_edit | Schema |
| DELETE | `smart_links/{smart_link_id}/conditions/{smart_link_condition_id}/` | Custom API Call | linking.smart_link_edit | Schema |
| GET | `smart_links/{smart_link_id}/document_types/` | Custom API Call | documents_types.document_type_view, linking.smart_link_view | Schema |
| POST | `smart_links/{smart_link_id}/document_types/add/` | Custom API Call | linking.smart_link_edit | Schema |
| POST | `smart_links/{smart_link_id}/document_types/remove/` | Custom API Call | linking.smart_link_edit | Schema |
| GET | `sources/` | `list_sources` | sources_setup.sources_setup_view | Live |
| POST | `sources/` | `create_source` | sources_setup.sources_setup_create | Unit |
| GET | `sources/{source_id}/` | `get_source` | sources_setup.sources_setup_view | Live |
| PUT | `sources/{source_id}/` | Custom API Call | sources_setup.sources_setup_edit | Schema |
| PATCH | `sources/{source_id}/` | `update_source` | sources_setup.sources_setup_edit | Unit |
| DELETE | `sources/{source_id}/` | `delete_source` | sources_setup.sources_setup_delete | Unit |
| GET | `sources/{source_id}/actions/` | `list_source_actions` | sources_setup.sources_setup_view | Live |
| GET | `sources/{source_id}/actions/{action_name}/` | Custom API Call | sources_setup.sources_setup_view | Schema |
| GET | `sources/{source_id}/actions/{action_name}/execute/` | Custom API Call | Context | Schema |
| POST | `sources/{source_id}/actions/{action_name}/execute/` | `upload_document`, `upload_document_file` | Context | Live |
| GET | `tags/` | `list_tags` | tags.tag_view | Live |
| POST | `tags/` | `create_tag` | tags.tag_create | Live |
| GET | `tags/{tag_id}/` | `get_tag` | tags.tag_view | Live |
| PUT | `tags/{tag_id}/` | Custom API Call | tags.tag_edit | Schema |
| PATCH | `tags/{tag_id}/` | `update_tag` | tags.tag_edit | Unit |
| DELETE | `tags/{tag_id}/` | `delete_tag` | tags.tag_delete | Unit |
| GET | `tags/{tag_id}/documents/` | `list_tag_documents` | documents.document_view, tags.tag_view | Live |
| GET | `templates/` | Custom API Call | Context | Schema |
| GET | `templates/{name}/` | Custom API Call | Context | Schema |
| GET | `trashed_documents/` | `list_trashed_documents` | documents.document_view | Live |
| GET | `trashed_documents/{document_id}/` | `get_trashed_document` | documents.document_view | Live |
| DELETE | `trashed_documents/{document_id}/` | `purge_document` | documents.document_delete | Unit |
| GET | `trashed_documents/{document_id}/image/` | Excluded · No binary adapter for this image | documents.document_version_view | — |
| POST | `trashed_documents/{document_id}/restore/` | `restore_document` | documents.document_restore | Live |
| GET | `user/current/login_attempts/` | Custom API Call | Context | Schema |
| GET | `users/` | `list_users` | user_management.user_view | Live |
| POST | `users/` | `create_user` | user_management.user_create | Unit |
| GET | `users/{user_id}/` | `get_user` | user_management.user_view | Live |
| PUT | `users/{user_id}/` | Custom API Call | user_management.user_edit | Schema |
| PATCH | `users/{user_id}/` | `update_user` | user_management.user_edit | Unit |
| DELETE | `users/{user_id}/` | `delete_user` | user_management.user_delete | Unit |
| GET | `users/{user_id}/color_modes/` | Custom API Call | Context | Schema |
| PUT | `users/{user_id}/color_modes/` | Custom API Call | Context | Schema |
| GET | `users/{user_id}/groups/` | `list_user_groups` | user_management.group_view, user_management.user_view | Live |
| GET | `users/{user_id}/login_attempts/` | Custom API Call | authentication_attempts.login_attempt_view | Schema |
| GET | `users/{user_id}/themes/` | Custom API Call | Context | Schema |
| PUT | `users/{user_id}/themes/` | Custom API Call | Context | Schema |
| GET | `users/current/` | `connection` | Context | Live |
| PUT | `users/current/` | Custom API Call | Context | Schema |
| PATCH | `users/current/` | Custom API Call | Context | Schema |
| DELETE | `users/current/` | Custom API Call | Context | Schema |
| GET | `users/current/color_modes/` | Custom API Call | Context | Schema |
| PUT | `users/current/color_modes/` | Custom API Call | Context | Schema |
| GET | `users/current/themes/` | Custom API Call | Context | Schema |
| PUT | `users/current/themes/` | Custom API Call | Context | Schema |
| GET | `web_links/` | `list_web_links` | web_links.web_link_view | Live |
| POST | `web_links/` | `create_web_link` | web_links.web_link_create | Unit |
| GET | `web_links/{web_link_id}/` | `get_web_link` | web_links.web_link_view | Unit |
| PUT | `web_links/{web_link_id}/` | Custom API Call | web_links.web_link_edit | Schema |
| PATCH | `web_links/{web_link_id}/` | `update_web_link` | web_links.web_link_edit | Unit |
| DELETE | `web_links/{web_link_id}/` | `delete_web_link` | web_links.web_link_delete | Unit |
| GET | `web_links/{web_link_id}/document_types/` | Custom API Call | documents_types.document_type_view, web_links.web_link_view | Schema |
| POST | `web_links/{web_link_id}/document_types/add/` | Custom API Call | web_links.web_link_edit | Schema |
| POST | `web_links/{web_link_id}/document_types/remove/` | Custom API Call | web_links.web_link_edit | Schema |
| GET | `workflow_templates/` | `list_workflow_templates` | document_states.workflow_view | Live |
| POST | `workflow_templates/` | `create_workflow_template` | document_states.workflow_create | Unit |
| GET | `workflow_templates/{workflow_template_id}/` | `get_workflow_template` | document_states.workflow_view | Live |
| PUT | `workflow_templates/{workflow_template_id}/` | Custom API Call | document_states.workflow_edit | Schema |
| PATCH | `workflow_templates/{workflow_template_id}/` | `update_workflow_template` | document_states.workflow_edit | Unit |
| DELETE | `workflow_templates/{workflow_template_id}/` | `delete_workflow_template` | document_states.workflow_delte | Unit |
| GET | `workflow_templates/{workflow_template_id}/document_types/` | `list_workflow_types` | document_states.workflow_view, documents_types.document_type_view | Live |
| POST | `workflow_templates/{workflow_template_id}/document_types/add/` | Custom API Call | document_states.workflow_edit | Schema |
| POST | `workflow_templates/{workflow_template_id}/document_types/remove/` | Custom API Call | document_states.workflow_edit | Schema |
| GET | `workflow_templates/{workflow_template_id}/documents/` | `list_workflow_documents` | document_states.workflow_view, documents.document_view | Live |
| GET | `workflow_templates/{workflow_template_id}/image/` | `download_workflow_image` | document_states.workflow_view | Live |
| GET | `workflow_templates/{workflow_template_id}/states/` | `list_workflow_states` | document_states.workflow_view | Live |
| POST | `workflow_templates/{workflow_template_id}/states/` | `create_workflow_state` | document_states.workflow_edit | Unit |
| GET | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/` | `get_workflow_state` | document_states.workflow_view | Live |
| PUT | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/` | Custom API Call | document_states.workflow_edit | Schema |
| PATCH | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/` | `update_workflow_state` | document_states.workflow_edit | Unit |
| DELETE | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/` | `delete_workflow_state` | document_states.workflow_edit | Unit |
| GET | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/actions/` | `list_state_actions` | document_states.workflow_view | Live |
| POST | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/actions/` | Excluded · Configure backend data directly in Mayan | document_states.workflow_edit | — |
| GET | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/actions/{workflow_template_state_action_id}/` | Custom API Call | document_states.workflow_view | Schema |
| PUT | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/actions/{workflow_template_state_action_id}/` | Custom API Call | document_states.workflow_edit | Schema |
| PATCH | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/actions/{workflow_template_state_action_id}/` | Custom API Call | document_states.workflow_edit | Schema |
| DELETE | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/actions/{workflow_template_state_action_id}/` | Custom API Call | document_states.workflow_edit | Schema |
| GET | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/documents/` | `list_state_documents` | document_states.workflow_view, documents.document_view | Live |
| GET | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/escalations/` | `list_escalations` | document_states.workflow_view | Live |
| POST | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/escalations/` | Custom API Call | document_states.workflow_edit | Schema |
| GET | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/escalations/{workflow_template_state_escalation_id}/` | Custom API Call | document_states.workflow_view | Schema |
| PUT | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/escalations/{workflow_template_state_escalation_id}/` | Custom API Call | document_states.workflow_edit | Schema |
| PATCH | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/escalations/{workflow_template_state_escalation_id}/` | Custom API Call | document_states.workflow_edit | Schema |
| DELETE | `workflow_templates/{workflow_template_id}/states/{workflow_template_state_id}/escalations/{workflow_template_state_escalation_id}/` | Custom API Call | document_states.workflow_edit | Schema |
| GET | `workflow_templates/{workflow_template_id}/transitions/` | `list_template_transitions` | document_states.workflow_view | Live |
| POST | `workflow_templates/{workflow_template_id}/transitions/` | `create_template_transition` | document_states.workflow_edit | Unit |
| GET | `workflow_templates/{workflow_template_id}/transitions/{workflow_template_transition_id}/` | `get_template_transition` | document_states.workflow_view | Live |
| PUT | `workflow_templates/{workflow_template_id}/transitions/{workflow_template_transition_id}/` | Custom API Call | document_states.workflow_edit | Schema |
| PATCH | `workflow_templates/{workflow_template_id}/transitions/{workflow_template_transition_id}/` | `update_template_transition` | document_states.workflow_edit | Unit |
| DELETE | `workflow_templates/{workflow_template_id}/transitions/{workflow_template_transition_id}/` | `delete_template_transition` | document_states.workflow_edit | Unit |
| GET | `workflow_templates/{workflow_template_id}/transitions/{workflow_template_transition_id}/fields/` | `list_transition_fields` | document_states.workflow_view | Live |
| POST | `workflow_templates/{workflow_template_id}/transitions/{workflow_template_transition_id}/fields/` | Custom API Call | document_states.workflow_edit | Schema |
| GET | `workflow_templates/{workflow_template_id}/transitions/{workflow_template_transition_id}/fields/{workflow_template_transition_field_id}/` | Custom API Call | document_states.workflow_view | Schema |
| PUT | `workflow_templates/{workflow_template_id}/transitions/{workflow_template_transition_id}/fields/{workflow_template_transition_field_id}/` | Custom API Call | document_states.workflow_edit | Schema |
| PATCH | `workflow_templates/{workflow_template_id}/transitions/{workflow_template_transition_id}/fields/{workflow_template_transition_field_id}/` | Custom API Call | document_states.workflow_edit | Schema |
| DELETE | `workflow_templates/{workflow_template_id}/transitions/{workflow_template_transition_id}/fields/{workflow_template_transition_field_id}/` | Custom API Call | document_states.workflow_edit | Schema |
| GET | `workflow_templates/{workflow_template_id}/transitions/{workflow_template_transition_id}/triggers/` | `list_transition_triggers` | document_states.workflow_view | Live |
| POST | `workflow_templates/{workflow_template_id}/transitions/{workflow_template_transition_id}/triggers/` | Custom API Call | document_states.workflow_edit | Schema |
| GET | `workflow_templates/{workflow_template_id}/transitions/{workflow_template_transition_id}/triggers/{workflow_template_transition_trigger_id}/` | Custom API Call | document_states.workflow_view | Schema |
| PUT | `workflow_templates/{workflow_template_id}/transitions/{workflow_template_transition_id}/triggers/{workflow_template_transition_trigger_id}/` | Custom API Call | document_states.workflow_edit | Schema |
| PATCH | `workflow_templates/{workflow_template_id}/transitions/{workflow_template_transition_id}/triggers/{workflow_template_transition_trigger_id}/` | Custom API Call | document_states.workflow_edit | Schema |
| DELETE | `workflow_templates/{workflow_template_id}/transitions/{workflow_template_transition_id}/triggers/{workflow_template_transition_trigger_id}/` | Custom API Call | document_states.workflow_edit | Schema |
