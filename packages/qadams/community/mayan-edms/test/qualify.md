# Qualify the published Mayan EDMS examples

Run this integration test on **disposable instances only**. It creates three Qadam connections and four flows, launches a Mayan workflow, attaches a tag to an existing fixture, uploads a PDF and records test runs. Each webhook has a fresh HMAC secret. The runner requests flow deactivation on exit. Destroy the test project and archive snapshot after each run, including failed runs. They retain credentials, files and records.

## Fixtures

Use Node.js 24 and a running Qadam Flow API, engine and worker. Bundle the exact connector version in this checkout and the webhook qadam pinned in the examples. Ensure the worker trusts the Mayan certificate and network policy permits the configured host. Use a short polling interval in the disposable project if desired. Set the webhook timeout high enough for file processing.

Start a fresh stock Mayan 4.12.2 instance with working Celery workers and search indexing. Use normal Mayan accounts and role permissions.

- Create two documents of the same type with distinct original PDFs. The first must have no tags or existing workflow instances. Grant each test reader visibility of exactly one document through its own object ACL. Neither reader should have global document view permission.
- Create a tag and enable a Web form upload source. Create a workflow template for this document type with automatic launch off, an initial state and one unconditional transition to a final state. The transition must accept a comment without any additional required fields.
- Use an operator with access to both fixtures, event history on the first, permission to launch and transition the workflow, tag documents, upload, read, search and download. A fresh PDF under 1 MiB serves as the upload fixture. Keep all data synthetic.

## Configuration

Set these variables in the process environment. Supply credentials from a local secret manager or protected test configuration. Never include a token on the command line, in a flow export or in source control.

| Variable | Value |
|---|---|
| `QADAM_URL` | Installation URL without `/api/v1`. HTTPS required except for a standalone loopback test server at `127.0.0.1` or `[::1]`. |
| `QADAM_TOKEN`, `QADAM_PROJECT_ID` | Qadam session bearer token and project ID for a test user allowed to create connections and publish flows. |
| `MAYAN_URL` | Verified HTTPS installation URL without `/api/v4`. |
| `MAYAN_TOKEN` | Operator's raw Mayan API token. |
| `MAYAN_ALICE_TOKEN`, `MAYAN_BOB_TOKEN` | Raw reader tokens for the first and second documents, respectively. |
| `MAYAN_TEST_PDF` | Path to the local PDF. |
| `MAYAN_EVENT_DOCUMENT_ID`, `MAYAN_SECOND_DOCUMENT_ID` | First and second document IDs. Defaults are 1 and 2. |
| `MAYAN_SOURCE_ID`, `MAYAN_TYPE_ID`, `MAYAN_TAG_ID` | Web form source, document type and tag IDs. Each defaults to 1. |
| `MAYAN_TEMPLATE_ID`, `MAYAN_TRANSITION_ID` | Workflow template and transition IDs. Each defaults to 1. |
| `MAYAN_POLL_TIMEOUT` | Maximum seconds for the production event run. Defaults to 390. Allow at least one full polling interval plus worker time. |
| `NODE_EXTRA_CA_CERTS` | Optional path to a PEM CA bundle for local HTTPS. Configure trust separately for the worker and its engine processes. |

From the `packages/qadams/community/mayan-edms` package directory, run the following command after confirming the instances are disposable.

```sh
QADAM_DISPOSABLE=YES node test/qualify.mjs
```

The runner imports the example flows with test connections and fixture IDs. It verifies Qadam discovery, both restricted lists, the uploaded document's readiness and original checksum, tag assignment, search visibility, the scheduled event and the resulting workflow log entry. It checks persisted production runs and exits nonzero on failure. For a timeout or transport failure, inspect Qadam run history and Mayan tasks before discarding the snapshot. Never replay a write to diagnose a partial upload.

## Verify the stock API contract directly

These opt-in Vitest suites run against Mayan without the Qadam server. Restore a fresh fixture snapshot before these suites and again before running the published flows. The tests add documents and ACLs, change and restore document state, launch workflows and generate downloads. Use a disposable operator with sufficient test permissions. The test application must trust the lab CA.

1. Prepare the two reader accounts above. Give the first reader document view, file view and document event access on the first document via its role. Keep the original file creation event in the feed and deny global event access. Record this role's ID. Create a cabinet and a free-text metadata type assigned to the document type. Confirm the first document can be found by label.
2. Use the same `MAYAN_URL`, `MAYAN_TOKEN`, `MAYAN_TAG_ID`, `MAYAN_TRANSITION_ID` and `MAYAN_TEST_PDF` settings as above. The direct transfer suite accepts a larger PDF up to 64 MiB if Mayan permits it. Use a multi-megabyte PDF for transfer testing and a separate small fixture for the published webhook.
3. Set `MAYAN_RESTRICTED_TOKEN` to the first reader's token. Set `MAYAN_RESTRICTED_ROLE_ID`, `MAYAN_DOCUMENT_ID`, `MAYAN_OTHER_DOCUMENT_ID`, `MAYAN_CABINET_ID`, `MAYAN_WORKFLOW_TEMPLATE_ID`, `MAYAN_TEST_DOCUMENT_TYPE_ID`, `MAYAN_TEST_METADATA_TYPE_ID` and `MAYAN_TEST_SOURCE_ID` to the respective numeric fixture IDs. The direct tests require explicit IDs.
4. Save the reference server's `/api/swagger.json` locally and point `MAYAN_SCHEMA` to its absolute path. This enables an exact comparison with [the inventory](../COVERAGE.md). The schema check can run on its own with no tokens or live flags.

Run in the package directory, using the local Vitest runner to keep credentials out of build caches.

```sh
MAYAN_TEST_CATALOG=1 MAYAN_TRIGGER_FIXTURES=1 MAYAN_TEST_FILE_TRANSFERS=1 \
  bun x vitest run --no-file-parallelism
```

Check for skipped tests when verifying a release. The live suites exercise upload and file revision modes, checksums, page rendering, export, metadata, ACL grant and revocation, checkout, search, trash, restore and tag-driven workflow transitions. Other routes marked Live in the inventory include separate manual checks. Revalidate them when changing the supported Mayan version.

## Verify optional parsing controls

Use a separate disposable server whose source advertises both `page_content` and `skip_auto_parsing` under `interfaces[].name = RESTAPI` on `GET /api/v4/sources/{source_id}/actions/document_upload/`. This test creates one document. Stock Mayan 4.12.2 does not advertise these arguments.

1. Use the same HTTPS and token settings as the direct tests. Set `MAYAN_TEST_SOURCE_ID` and `MAYAN_TEST_DOCUMENT_TYPE_ID` for a web form and a type with automatic parsing **on**. Grant source visibility (`sources_setup.sources_setup_view`), document creation, document viewing (`documents.document_view`), file and parsed content viewing, and **Import parsed page content at upload** on the type. The test also reads the type's parsing setting, which requires `document_parsing.document_type_setup`. This grants configuration rights. Use it only for the disposable test operator.
2. Set `MAYAN_TEST_PDF` to a synthetic three-page PDF with an empty middle page. Its text must differ from the text the test supplies.
3. Run the following in the package directory. The test checks the digest, page numbers and stored text including the blank page. It uses a unique first-page marker to distinguish imported content from a fresh parse.

```sh
MAYAN_TEST_PAGE_CONTENT=1 bun x vitest run test/files.test.ts -t 'preserves supplied text'
```

In the editor, select a stock source and then a supporting source. Only advertised controls should appear. Verify that **Skip automatic parsing** is off by default. Import a saved flow requesting both options into a test installation missing one of them. Confirm the action reports the unsupported option and source without any upload POST.

## Editor checks

Import each example as a draft. Bind the connections and set fresh webhook secrets. In the intake flow confirm the source, type and tag selectors show permitted values. Check the receipt and dynamic document and file mappings in the editor. Run the list step with each restricted connection and confirm each sees only its own fixture. Test the event trigger on the first document and inspect its ID fields. Test uploads and transitions on fresh data before comparing the published runs. Testing a step can perform a real write.
