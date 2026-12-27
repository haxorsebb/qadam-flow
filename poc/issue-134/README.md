# Per-flow error workflows

Use a separate test project and synthetic data for qualification. Keep the existing appliance regression flow intact. The string below names a fixture only. This exercise never opens, moves or imports a document.

## Deploy and configure

Use the same image for APP and WORKER. Build the matching runtime-images feature branch from the pinned fork revision. The synced upstream counter 2640 gives platform version `2.0.0-main.2640` with the pending changesets. A plain unstamped checkout reports 1.1.0, below the Sub Flows compatibility floor. The builder checks the version, migration, both triggers and the new action before a push. Let the API apply the additive PostgreSQL migration on startup.

1. In the source project, create a flow called **Review failed documents**. Select **Sub Flows → Flow Error**, then add **Sub Flows → Get Failed Execution**. Publish and enable it. A notification-only workflow can omit the action.
2. Open the source in the builder. In the flow actions menu choose **Error workflow**, select **Review failed documents**, save and publish the source. Editing requires flow write and run read permissions in addition to the normal flow operation permissions. Other sources can choose the same handler.
3. For the existing diagnostic flow use **Catch Webhook → Code (Document Context) → Code (throw)**. Keep both retry and continue-on-failure off. The first Code step can use the following synthetic fixture.

```ts
export const code = async () => ({
  document: {
    claimedPath: "/data/ingress/processing/fixture.pdf",
    metadata: { type: "invoice", reference: "TEST-001" }
  }
})
```

The next Code step deliberately fails.

```ts
export const code = async () => {
  throw new Error("Intentional runtime failure for issue #134")
}
```

4. Publish and enable the source. POST the JSON body `{"source":"issue-134","probe":"failure-context-002","value":42}` to its **production** webhook. A builder step test or sample does not dispatch. Keep production webhook URLs private.
5. In **Runs**, verify the source is **Failed** and a single **Review failed documents** child succeeded. Match the trigger's `runId` to the failed source. Confirm the trigger contains no stack or document body.
6. Inspect **Get Failed Execution**. Expect `status = AVAILABLE`, the probe at `steps.trigger.output.body.probe` and the fixture at `steps.step_2.output.document.claimedPath`. The invoice reference is at `steps.step_2.output.document.metadata.reference`. The original diagnostic flow used `step_2` before `step_1`. A newly created flow can have different keys. Inspect the executed version and use step names, never the displayed label or numeric order.

## Behaviour and limits

- The assignment belongs to the source version. Draft edits take effect on publication. Choose **None** and publish to remove it. Duplicating within the same project preserves the selected version’s assignment. If the handler is disabled, re-enable it or change the assignment before publishing the copy. Importing a template clears the project-local assignment. Restoring a previous version as a draft restores its setting.
- The trigger reports project, flow, flow version, run ID, terminal status, finish time, failed step when known and a generic message. The action accepts no source ID. It runs only in the handler. Pass selected fields explicitly to other flows.
- Production FAILED, TIMEOUT, INTERNAL_ERROR, MEMORY_LIMIT_EXCEEDED, LOG_SIZE_EXCEEDED and QUOTA_EXCEEDED qualify after automatic retries. Success, cancellation, pause, test runs and continued step errors that end successfully do not. Dispatch never retries or repairs the source.
- The target is resolved at dispatch. A disabled, deleted or incompatible target is skipped. A queued job keeps its selected version. Delivery failures are retried with backoff. Handler failure is a separate failed run. Handler descendants cannot dispatch another handler in the same run chain.
- Retried from the failed step, a run reuses its ID. A new failure on that attempt gets its own dispatch. An older handler gets `STALE` and empty steps once its source attempt is superseded. Retry on the latest version creates another source ID. To retry a failed handler itself use the failed-step strategy.
- `MISSING` means the retained log is absent, empty or outside its retention window. Redaction markers, omitted loop bodies and output references remain subject to normal logging limits. Even with `AVAILABLE`, verify the required field and its type. Missing or unsafe data means manual review. Never use a path from a run as direct authorization to move a file.
- A handler can log the action output just like any other step. Turn off output logging for sensitive data and avoid copying it into downstream inputs. Use only a restricted helper for a later quarantine test. Keep an idempotency key such as source run ID plus failure finish time for external actions.

## Negative checks

Duplicate the assigned source from the builder and from the Automations list. Reopen each draft and check that **Error workflow** already shows **Review failed documents** without manually assigning it. Publish a successful variant and verify no handler starts. Publish a failing variant and verify the shared handler returns the duplicate’s distinct probe. Disable the handler after publishing the source and verify the source still fails independently. Re-enable the handler for a new failure. Add a delay before the action, retry the source from the failed step during the delay and check that the earlier handler gets STALE. Make the handler itself fail and confirm there is no recursive execution.

For an authorized database operator, the following read-only query diagnoses delivery without selecting the journal. Bind the project and source run IDs in the SQL client.

```sql
SELECT id AS handler_run_id, generation, state, diagnostic, attempts, "nextAttempt"
FROM flow_error_dispatch
WHERE "projectId" = $1 AND "sourceRunId" = $2
ORDER BY generation
```

PENDING awaits resolution. READY reserves a child. DISPATCHED means the job was handed to the queue. Inspect the child run for its result. SKIPPED includes a reason. The queue key protects initial delivery during acknowledgement loss. Normal queue durability, retry and retention limits apply. See [the design decision](../../adr/appliance/0009-per-flow-error-workflows.md).
