#!/bin/bash
set -e

BRIDGE_URL="http://127.0.0.1:4000"

echo "=== Agent Browser Bridge E2E Test ==="

echo "1. Health check"
curl -s $BRIDGE_URL/health | grep '"status":"ok"' > /dev/null
echo "✅ Health check passed"

echo "2. Pairing"
PAIR_RES=$(curl -s -X POST $BRIDGE_URL/pair/start \
  -H "Content-Type: application/json" \
  -d '{"extensionId":"e2e-test-ext","clientName":"E2E Test Client"}')

SESSION_ID=$(echo $PAIR_RES | grep -o '"pairingSessionId":"[^"]*' | cut -d'"' -f4)
PAIRING_CODE=$(echo $PAIR_RES | grep -o '"pairingCode":"[^"]*' | cut -d'"' -f4)

CONFIRM_RES=$(curl -s -X POST $BRIDGE_URL/pair/confirm \
  -H "Content-Type: application/json" \
  -d "{\"sessionId\":\"$SESSION_ID\",\"pairingCode\":\"$PAIRING_CODE\"}")

TOKEN=$(echo $CONFIRM_RES | grep -o '"accessToken":"[^"]*' | cut -d'"' -f4)

if [ -z "$TOKEN" ]; then
  echo "❌ Failed to pair and get token"
  exit 1
fi
echo "✅ Paired successfully. Token acquired."

echo "3. Capture Item"
CAPTURE_RES=$(curl -s -X POST $BRIDGE_URL/api/captures \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"sourceUri":"https://example.com","sourceType":"page","title":"Example","rawText":"This is an example test capture."}')

ITEM_ID=$(echo $CAPTURE_RES | grep -o '"itemId":"[^"]*' | cut -d'"' -f4)

if [ -z "$ITEM_ID" ]; then
  echo "❌ Failed to capture item"
  exit 1
fi
echo "✅ Item captured: $ITEM_ID"

echo "4. Create Proposal"
PROP_RES=$(curl -s -X POST $BRIDGE_URL/api/items/$ITEM_ID/proposals/custom \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"proposalType":"note","title":"Test Note","specMd":"This is the content"}')

PROP_ID=$(echo $PROP_RES | grep -o '"id":"[^"]*' | head -n 1 | cut -d'"' -f4)
APP_ID=$(echo $PROP_RES | grep -o '"id":"[^"]*' | tail -n 1 | cut -d'"' -f4)

if [ -z "$PROP_ID" ]; then
  echo "❌ Failed to create proposal"
  exit 1
fi
echo "✅ Proposal created: $PROP_ID"

echo "5. Approve Proposal"
APP_RES=$(curl -s -X POST $BRIDGE_URL/api/approvals/$APP_ID/respond \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"decision":"allow_once"}')

echo "✅ Proposal approved"

echo "6. Build Proposal"
BUILD_RES=$(curl -s -X POST $BRIDGE_URL/api/proposals/$PROP_ID/build \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{}')

PATHS=$(echo $BUILD_RES | grep -o '"paths":\["[^"]*"' || true)

if [ -z "$PATHS" ]; then
  echo "❌ Failed to build artifact"
  exit 1
fi
echo "✅ Artifact built successfully"

echo "=== All E2E Tests Passed ==="
