---
status: accepted
date: 2026-12-27
deciders: ["haxorsebb"]
issue: "haxorsebb/n8n-appliance#134"
supersedes: null
superseded-by: null
---

# 0009. Dispatch a queued handler for each failed production attempt

Builds on [ADR 0007](../0007-callable-flows-start-from-a-webhook-only-for-a-verified-parent-run.md) and its verified, nonterminal parent requirement for callable webhooks.

## Decision

Store one optional project-local handler external ID on each source version. Save a sanitized event with the failure, then deliver it internally as an asynchronous child using the enabled, published Flow Error target. Use the existing Sub Flows package and job path. The current handler may read retained step data on demand while the original attempt is still identifiable.

## Context

[Appliance issue 134](https://github.com/haxorsebb/n8n-appliance/issues/134) needs the output of a successful earlier step after a later step throws. Notification-only handlers need no document data. A failed parent has already terminated and cannot authenticate as a running caller. At the [synced base](https://github.com/haxorsebb/qadam-flow/blob/ddcb73100895d5c6c7ebbf1a2c600d53cd7d4439/packages/server/api/src/app/flows/flow-run/flow-runs-queue.ts#L218-L229), the metadata consumer acknowledges the Redis record before running finish hooks. A crash can lose a delivery triggered only by those hooks. A [manual retry from a failed step](https://github.com/haxorsebb/qadam-flow/blob/ddcb73100895d5c6c7ebbf1a2c600d53cd7d4439/packages/server/api/src/app/flows/flow-run/flow-run-service.ts#L242-L318) reuses the run ID and can overwrite the journal.

## Options considered

### Option A — internal enqueue with a transactional outbox (chosen)

One row per run ID and retry generation identifies the failure, the destination and the reserved handler ID. PostgreSQL commits it alongside the terminal result. API instances poll the indexed due rows and lock them with SKIP LOCKED. Delivery rechecks the published target and uses the ordinary queue. No pending parent, webhook exception, additional credential or duplicate journal is needed.

### Option B — call a webhook from a finish hook

This would require a new trust path for terminal parents. A crash between acknowledgement and dispatch could also lose the event.

### Option C — copy the entire journal

This would retain a second copy of inputs and outputs even for notifications. The selected policy instead returns STALE when a later attempt has superseded the original and MISSING for absent or expired data.

## Consequences

The application adds a table and two columns. Run cleanup cascades to its dispatch rows. The metadata transaction remains independent of handler execution. A child failure leaves the source unchanged. An unavailable target is recorded as skipped. A lost enqueue acknowledgement is reconciled through the reserved job ID and a 24-hour BullMQ deduplication key restricted to the initial delivery. Retention and Redis durability remain operational dependencies. The stale terminal-report guard compares worker finish times to the retry start on the API. Both containers use the same host clock on this appliance. Separate worker hosts need synchronized clocks. External side effects still need idempotency, especially after an operator retry or a worker crash.

The action exposes data that the source logged. Its output can itself appear in the handler log. Treat handlers like any other privileged flow, limit project membership and opt out of unnecessary logging. A missing, redacted, truncated or stale context requires manual review for document processing.

## Evidence

The [failed-run inspection](https://github.com/haxorsebb/n8n-appliance/issues/134) recovered an earlier Code step's nested metadata. The [worker test](../../packages/server/api/test/integration/ce/flows/flow-run/execute-flow-e2e.test.ts) reproduces the sequence using a real webhook route, an isolated Code runtime and a queued handler. [Integration tests](../../packages/server/api/test/integration/ce/flows/flow-run/error-workflow.test.ts) cover retries, retention and authorization.

## Follow-ups

Run the [appliance qualification](../../poc/issue-134/README.md) before integration. Keep the restricted quarantine helper and its disposable-file regression under issue 41. Coordinate with upstream after the fork demonstration.
