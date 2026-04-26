# Agent Bridge → Hermes Webhook Contract v1

## Purpose

Agent Browser Bridge sends signed local webhook events to Hermes so Hermes can react to browser captures and human approvals.

Hermes should update its generic webhook adapter to accept this contract directly instead of forcing Agent Bridge to downgrade to the old generic `X-Webhook-Signature` + `event_type` payload shape.

## Endpoint

Configured Hermes subscription route:

```txt
POST http://127.0.0.1:8644/webhooks/agent-bridge
Content-Type: application/json
```

Route accepts only:

- `bridge.item_captured`
- `bridge.approval_allowed`

## Headers

Every request MUST include:

```txt
Content-Type: application/json
X-Agent-Bridge-Event: <eventType>
X-Agent-Bridge-Delivery: <deliveryId>
X-Agent-Bridge-Timestamp: <unix-seconds>
X-Agent-Bridge-Signature: v1=<hex-hmac-sha256>
```

### Header semantics

- `X-Agent-Bridge-Event`: event type. Same value as JSON envelope `eventType`.
- `X-Agent-Bridge-Delivery`: unique delivery/attempt id for idempotency.
- `X-Agent-Bridge-Timestamp`: Unix timestamp in seconds.
- `X-Agent-Bridge-Signature`: HMAC-SHA256 signature, prefixed with `v1=`.

## Signature

Signature input:

```txt
<X-Agent-Bridge-Timestamp>.<raw-request-body>
```

Algorithm:

```ts
const rawBody = JSON.stringify(envelope);
const timestamp = Math.floor(Date.now() / 1000).toString();
const sig = crypto
  .createHmac('sha256', webhookSecret)
  .update(`${timestamp}.${rawBody}`)
  .digest('hex');

headers['X-Agent-Bridge-Signature'] = `v1=${sig}`;
```

Hermes validation:

```python
expected = hmac.new(
    secret.encode(),
    f"{timestamp}.".encode() + raw_body,
    hashlib.sha256,
).hexdigest()
valid = hmac.compare_digest(signature_header, f"v1={expected}")
```

Hermes SHOULD reject requests when:

- signature header missing
- timestamp header missing
- timestamp older/newer than allowed skew, recommended ±300 seconds
- signature prefix is not `v1=`
- HMAC mismatch

## Envelope

All events use the same envelope:

```ts
type AgentBridgeWebhookEnvelope<T> = {
  eventId: string;
  eventType: 'bridge.item_captured' | 'bridge.approval_allowed';
  occurredAt: string; // ISO-8601
  bridgeId: string;
  payload: T;
};
```

## Event: `bridge.item_captured`

Sent after the bridge stores a redacted browser capture.

### Payload

```ts
type ItemCapturedPayload = {
  itemId: string;
  sourceUri: string;
  domain?: string;
  title?: string;
  sourceType: 'page_capture' | 'selection' | 'visible_thread' | 'x_bookmark' | 'manual';
  capturedAt: string; // ISO-8601
};
```

### Example

```json
{
  "eventId": "019dca8d-fb10-7883-9808-b9f19f897cba",
  "eventType": "bridge.item_captured",
  "occurredAt": "2026-04-26T16:09:55.727Z",
  "bridgeId": "local-bridge-1",
  "payload": {
    "itemId": "019dca8d-fb0e-7883-9808-9f54599d0dad",
    "sourceUri": "https://x.com/heynavtoor/status/2047942872994029682",
    "domain": "x.com",
    "title": "Nav Toor on X",
    "sourceType": "page_capture",
    "capturedAt": "2026-04-26T16:09:04.087Z"
  }
}
```

### Hermes behavior

On `bridge.item_captured`, Hermes should:

1. Fetch the item via Agent Bridge MCP: `mcp_agent_bridge_saved_item_get`.
2. Optionally rank/classify it: `mcp_agent_bridge_saved_items_rank`.
3. Summarize it to Sarvesh or ask what to do.
4. Do **not** approve or build anything.

## Event: `bridge.approval_allowed`

Sent after the human approves a proposal via bridge UI/API.

### Payload

```ts
type ApprovalAllowedPayload = {
  approvalId: string;
  proposalId: string;
  itemId: string;
  proposalType: 'note' | 'research_brief' | 'skill' | 'project_seed';
  decision: 'allow_once' | 'allow_run';
};
```

### Example

```json
{
  "eventId": "019dca90-1111-7222-8333-abcdefabcdef",
  "eventType": "bridge.approval_allowed",
  "occurredAt": "2026-04-26T16:15:00.000Z",
  "bridgeId": "local-bridge-1",
  "payload": {
    "approvalId": "019dca90-aaaa-bbbb-cccc-111111111111",
    "proposalId": "019dca90-bbbb-cccc-dddd-222222222222",
    "itemId": "019dca8d-fb0e-7883-9808-9f54599d0dad",
    "proposalType": "note",
    "decision": "allow_once"
  }
}
```

### Hermes behavior

On `bridge.approval_allowed`, Hermes should:

1. Build the proposal via Agent Bridge MCP: `mcp_agent_bridge_proposal_build({ proposalId })`.
2. Verify artifact metadata via `mcp_agent_bridge_artifact_open({ proposalId })`.
3. Report artifact path/status to Sarvesh.

## Hermes adapter compatibility patch

Patch `gateway/platforms/webhook.py`.

### 1. Signature validation

Extend `_validate_signature()` before old generic fallback:

```python
ab_sig = request.headers.get("X-Agent-Bridge-Signature", "")
ab_ts = request.headers.get("X-Agent-Bridge-Timestamp", "")
if ab_sig or ab_ts:
    if not ab_sig.startswith("v1=") or not ab_ts:
        return False
    # Optional but recommended: reject clock skew > 300 seconds.
    expected_hex = hmac.new(
        secret.encode(),
        ab_ts.encode() + b"." + body,
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(ab_sig, f"v1={expected_hex}")
```

Keep existing support for:

- `X-Hub-Signature-256`
- `X-Gitlab-Token`
- `X-Webhook-Signature`

### 2. Event detection

Current generic adapter checks GitHub/GitLab headers and `payload.event_type`.

Change to prefer Agent Bridge fields:

```python
event_type = (
    request.headers.get("X-Agent-Bridge-Event", "")
    or payload.get("eventType", "")
    or payload.get("event_type", "")
    or request.headers.get("X-GitHub-Event", "")
    or request.headers.get("X-GitLab-Event", "")
    or "unknown"
)
```

Also validate when both header and payload exist:

```python
header_event = request.headers.get("X-Agent-Bridge-Event", "")
payload_event = payload.get("eventType", "")
if header_event and payload_event and header_event != payload_event:
    return web.json_response({"error": "Event header/body mismatch"}, status=400)
```

### 3. Delivery/idempotency id

Prefer Agent Bridge delivery header:

```python
delivery_id = (
    request.headers.get("X-Agent-Bridge-Delivery")
    or request.headers.get("X-GitHub-Delivery")
    or request.headers.get("X-Request-ID")
    or str(int(time.time() * 1000))
)
```

## Test vectors

Use secret:

```txt
test_secret
```

Use timestamp:

```txt
1777219200
```

Use body exactly:

```json
{"eventId":"evt_1","eventType":"bridge.item_captured","occurredAt":"2026-04-26T16:09:55.727Z","bridgeId":"bridge_1","payload":{"itemId":"item_1","sourceUri":"https://example.com/post","domain":"example.com","sourceType":"page_capture","capturedAt":"2026-04-26T16:09:04.087Z"}}
```

Expected signature is produced over:

```txt
1777219200.{body_above}
```

Generate expected value:

```bash
python3 - <<'PY'
import hmac, hashlib
secret = b'test_secret'
ts = '1777219200'
body = '{"eventId":"evt_1","eventType":"bridge.item_captured","occurredAt":"2026-04-26T16:09:55.727Z","bridgeId":"bridge_1","payload":{"itemId":"item_1","sourceUri":"https://example.com/post","domain":"example.com","sourceType":"page_capture","capturedAt":"2026-04-26T16:09:04.087Z"}}'
print('v1=' + hmac.new(secret, f'{ts}.'.encode() + body.encode(), hashlib.sha256).hexdigest())
PY
```

## Curl smoke test

```bash
BODY='{"eventId":"evt_1","eventType":"bridge.item_captured","occurredAt":"2026-04-26T16:09:55.727Z","bridgeId":"bridge_1","payload":{"itemId":"item_1","sourceUri":"https://example.com/post","domain":"example.com","sourceType":"page_capture","capturedAt":"2026-04-26T16:09:04.087Z"}}'
TS=$(date +%s)
SIG=$(python3 - <<PY
import hmac, hashlib, os
secret = os.environ['WEBHOOK_SECRET'].encode()
ts = os.environ['TS']
body = os.environ['BODY']
print('v1=' + hmac.new(secret, f'{ts}.'.encode() + body.encode(), hashlib.sha256).hexdigest())
PY
)

curl -i http://127.0.0.1:8644/webhooks/agent-bridge \
  -H 'Content-Type: application/json' \
  -H 'X-Agent-Bridge-Event: bridge.item_captured' \
  -H 'X-Agent-Bridge-Delivery: smoke-1' \
  -H "X-Agent-Bridge-Timestamp: $TS" \
  -H "X-Agent-Bridge-Signature: $SIG" \
  --data "$BODY"
```

## Current known failure

Before Hermes is patched, Agent Bridge sends valid new-contract headers but Hermes rejects them because it only recognizes old signature headers.

Observed logs:

```txt
[webhook] Invalid signature for route agent-bridge
```

Bridge audit:

```txt
webhook_failed eventType=bridge.item_captured error=http_401
```
