# Mayan EDMS for Qadam Flow

Connect to an existing Mayan server to file documents, search the archive, work with files and versions, manage access, or move a document through a workflow. This community qadam uses the stock REST API. It requires no Mayan extension.

| Component | Qualified configuration |
| --- | --- |
| Mayan EDMS | 4.12.2, REST API v4 over HTTPS, PostgreSQL, Celery workers and search indexing |
| Qadam Flow | 1.1.0 workspace, connector 0.0.1, Node.js 24 and Bun 1.3.14 |
| Other Mayan versions | Unverified. Check the [4.12 upload changes](https://docs.mayan-edms.com/chapters/releases/4.12.html#upgrade-notes) and compare the server schema before upgrading. No fallback to the legacy upload endpoint. |

See the [API and permission inventory](COVERAGE.md) for all 409 documented operations, live and simulated test evidence, advanced JSON calls and explicit gaps. A named action covers the described use of a route. Mayan can expose additional parameters or object types on the same route.

## Set up a connection

1. Confirm that the Qadam engine can reach the canonical HTTPS URL, including any installation prefix, for example `https://archive.example.org/office`. Configure the issuing CA, network policy and proxy routing on the processes that test and run flows. Use the same hostname as the certificate. Keep TLS verification and outbound protections enabled.
2. Get the account's API token directly from the Mayan administrator or, on a password-enabled server, use a trusted HTTPS client to submit `username` and `password` to `POST /api/v4/auth/token/obtain/` under that installation. Read `token` from the JSON response. Keep credentials out of shell history, screenshots, workflow data and logs.
3. In the editor, add a Mayan EDMS step and create a connection. Enter the installation URL without `/api/v4/` and paste just the key into **API token**. Qadam sends `Authorization: Token <key>` and validates the active account with `GET /api/v4/users/current/`. An administrator role is unnecessary. Basic credentials, browser sessions and optional OIDC Bearer tokens are separate mechanisms. The connection never switches schemes.
4. Test **List Documents** with a limited account. Verify a known accessible document and one that should be inaccessible before granting access to the connection.

**Every run acts as the token owner.** This includes editor previews, selectors, scheduled events, file transfers and webhooks. A request to a shared flow cannot select or impersonate a Mayan user. Use personal connections for individual rights, or explicitly provision a narrowly authorized automation account for shared work. Restrict who can edit, invoke and inspect the flow. A caller can exercise any privilege the flow exposes.

Stock [Django REST token authentication](https://www.django-rest-framework.org/api-guide/authentication/#tokenauthentication) reuses one key per account without independent scopes or automatic expiry. Obtaining the key again does not rotate it. To revoke access, have an authorized Mayan administrator delete the account's REST token in Mayan's Django administration or management environment. For rotation, obtain a replacement and update and test **all** clients using that account. Removing a Qadam connection alone leaves the Mayan key valid.

## Build a flow

- Select a parent before loading files, versions, pages or transitions. Standard selectors request one page of 50 records. Enter a name where Mayan supports search, `#2` for page two, or `invoice #2` for the next search page. Sources and template choices filter the requested page locally. Switch to a dynamic value for a positive numeric ID. Permission and event definitions use their namespaced keys.
- List and search actions return `results`, `count`, `page` and `nextPage`. Request 1–100 records per page. Stop when `nextPage` is null and cap any flow loop. Use **Get Document Search Fields** before mapping custom criteria. Saved results are temporary. Search indexing and OCR can lag file creation.
- Object actions preserve Mayan fields such as `id` and add selected path IDs such as `documentId`. A response without a body can return `success` and the selected IDs. HTTP 202 indicates `accepted`. Check the affected resource before downstream steps rely on completion.
- Leave optional edit fields unmapped to keep their values. Use an explicit No to turn a setting off. Each DELETE requires confirmation, including checking in a document. Moving to trash and permanent deletion are separate operations. Test writes only on disposable data.
- **Admin ·** steps cover users, groups, roles, permissions, document ACLs, sources and other privileged resources. Keep administrative connections separate. Object visibility alone need not grant file download, tag assignment, workflow execution or ACL changes. Use [the permission column](COVERAGE.md) to identify the relevant grants on the document, type, source and related objects.

### Upload and resume safely

1. Choose an enabled interactive source such as a Web form, a document type and an incoming Qadam file in **Upload document**. The action posts multipart data to `sources/{id}/actions/document_upload/execute/` with `immediate_mode=true`. The response is a stub. Save `documentId` and `receipt` from the accepted result. **Create Document Stub** alone only creates an empty record.
2. Map `{{step_1.output.receipt}}` into **Wait for document** on the same connection. It checks the newest file's SHA-256 and the requested version change. Waits are bounded to 1–120 seconds, default 30. Enable **Stop on timeout** for a linear flow. Otherwise branch on `status` and use the same receipt for another bounded wait when `pending`. A pending result can indicate a processing failure. Inspect Mayan's source errors and task logs before retrying.
3. On `ready`, use `documentId` to attach a tag, add metadata or file the document in a cabinet. These are separate writes. Resume at the failed step after checking existing assignments. Use `documentId` and `fileId` for **Download original file**. Its `file` output is a Qadam file reference verified against Mayan's size and digest.
4. To revise a document, choose **Upload additional file**. Keep the existing version, append pages or replace the active version. Serialize changes to one document. The receipt correlates IDs and bytes and cannot identify competing uploads of identical content.

An interrupted write can succeed on the server even when Qadam receives no ID. Reconcile against Mayan before resubmitting. The connector does not replay writes. Protect external intake against duplicate requests using a durable business identifier. Do not retry an entire flow after a partial success.

For a rendered PDF, **Export document version** queues a job without a download ID. Check **List Downloads**, then supply the intended ID to **Download export**. Never select the most recent download blindly on a shared account.

### Optional parsing controls

After you select an upload source, **Upload document** shows the parsing controls advertised by the source's `RESTAPI` interface. Each control is independent. A stock 4.12.2 source offers neither. Discovery requires source visibility (`sources_setup.sources_setup_view`). Ordinary uploads work even if you have no permission to inspect the source.

- **Page content** takes an ordered array of page strings. Leave it empty for a normal upload. Include `""` for every blank page. For example, `["# Invoice", "", "Payment terms"]` describes a three-page PDF. Supply text for the final file after any page reordering. The action sends `page_content` with the pages and the SHA-256 of those exact file bytes, with archive expansion off. The server verifies the checksum and page map. It cannot verify the accuracy of the text.
- **Skip automatic parsing** defaults to off. With it off, Mayan follows the document type setting and may replace any supplied text. **Turn it on explicitly to preserve supplied pages without a second parse.** It also works without supplied pages on sources that advertise it. It leaves version OCR and manual parsing unchanged.

Grant **Import parsed page content at upload** (`document_parsing.content_import`) on the target document type only to trusted producers. The reference implementation accepts up to 300 pages, 250,000 Unicode characters per page and 2 MiB of staged JSON including server metadata. Individual servers can impose lower request limits.

For saved flows, the inputs are `parsing.pageContent` and `parsing.skipAutoParsing`. The latter must be a boolean. The action rechecks any requested option using the current source and connection before sending the file. If it cannot verify support, it stops without posting. After acceptance, **Wait for document** checks file readiness. To verify imported text, use **List File Pages** and **Get Parsed Page Text** after parsing completes. If the contents do not match, inspect the existing document and its parsing errors before considering another upload.

### Events and workflows

| Trigger | Required scope |
| --- | --- |
| New Document | Global event visibility and current access to the document. Its first file can still be pending. |
| New File, Workflow Transition | One document and access to the nested file or workflow instance. The global event omits the parent needed to check access. |
| Metadata or Tag Changed | One document by default, or explicit global access. |
| Mayan Event | Select an event key such as `tags.attach`. Use a single document for file or workflow events. |

Prefer document event access. Global event visibility is a separate, broad privilege. Triggers return `event_id`, `event_type`, `timestamp` and applicable IDs without actor or target snapshots. Raw event list actions can contain sensitive history. Check current visibility again when reading the target. For a state change, select the document and running instance, list available transitions and supply the transition ID plus any configured fields as one JSON object. Use workflow history to verify the result.

Enabling a flow sets its checkpoint at the current feed head. Testing samples recent records without moving it. Each poll scans up to 20 pages of 50, keeps a 32-ID overlap, emits at most 50 matches in ID order and uses a 180-second lease to avoid concurrent polls. Missed checkpoints, oversized backlogs and timeouts stop advancement. Reconcile gaps with Mayan history before disabling and re-enabling, which starts from now. Late commits outside the overlap or a crash between checkpointing and downstream execution can lose events. Deduplicate downstream effects using the Mayan instance and `event_id`. Delivery has no exactly-once guarantee.

### Importable examples

Import a template into a test project, bind each Mayan step to a connection, replace fixture IDs and test before publishing.

- [List documents](examples/mayan-list.json) exercises visibility under the selected account.
- [Intake](examples/mayan-intake.json) accepts a small PDF as `body.file` using a data URI. It waits, tags, searches and returns IDs and a checksum. The download uses the verified upload IDs, independent of index freshness.
- [Advance review](examples/mayan-event.json) transitions a running workflow when **any** tag is attached to the selected document. Choose a valid instance and transition. Add a condition if your policy depends on a specific tag.

The two webhook examples require separate, random HMAC secrets. Sign the exact request bytes with HMAC-SHA256 and send the hex digest in `x-signature`. See the [test client](test/qualify.mjs). Limit callers and protect against replays. Treat configured flows, exports, run history, file storage and webhook responses as sensitive. The supplied templates contain no secrets.

## Limits and troubleshooting

- **Custom API Call** accepts a relative resource such as `documents/42/comments/`, scalar query parameters and JSON. Use it for documented variants and uncommon operations. The path cannot supply a host, query, fragment or credentials. Redirects, authorization overrides, batch requests, credential management and binary transfers are restricted. Keep secrets and backend configuration in Mayan.
- Files are buffered and limited to 64 MiB each, JSON responses to 8 MiB. Qadam's own file, webhook, worker memory and timeout settings can impose smaller limits. Budget extra memory for multipart copies. API calls normally time out after 30 seconds, with up to 120 seconds for transfers.
- **401** usually means an invalid key or inactive account. For **403** verify the connection owner, role membership, object ACLs and related objects. For **404** verify the installation path, object visibility and parent ID. A successful connection only proves identity.
- **409** requires refreshing state. **429** and selected gateway errors receive at most two short GET retries within the request deadline. Longer `Retry-After` delays are reported to the flow. For timeouts, redirects, HTML or server errors check the canonical API URL, TLS, proxy and task state. Page image reads briefly retry a server-side cache lock.

## Build and verification

From the repository root with its pinned tooling, run

```sh
bun install --frozen-lockfile
bun x turbo run build lint typecheck test --filter=@aiqadam/qadam-mayan-edms
```

Include this workspace package in the Qadam build used by both the API and worker. If the development instance filters local packages, include `mayan-edms` in `AP_DEV_QADAMS` alongside `webhook` for the examples. Confirm discovery in the editor. This change does not publish an npm package.

The default tests use synthetic responses. [Integration instructions](test/qualify.md) cover the stock server contract tests, published flows and role separation. The English translation catalog is in `src/i18n/translation.json`. The locale files translate core editor labels and fall back to English for remaining text.
