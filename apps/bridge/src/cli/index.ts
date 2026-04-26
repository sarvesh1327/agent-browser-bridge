#!/usr/bin/env node
import 'dotenv/config';
/**
 * CLI for Agent Browser Bridge.
 * Commands: status, inbox, item, approvals, approve, deny, artifacts
 */

import { BRIDGE_BASE_URL } from '@agent-bridge/common';

const bridgeUrl = process.env.BRIDGE_URL || BRIDGE_BASE_URL;
const token = process.env.BRIDGE_TOKEN || '';

async function req(method: string, path: string, body?: unknown) {
  const resp = await fetch(`${bridgeUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  return resp.json();
}

const [,, cmd, ...args] = process.argv;

async function main() {
  switch (cmd) {
    case 'status': {
      const data = await fetch(`${bridgeUrl}/health`).then(r => r.json());
      console.log('Bridge Status:');
      console.log(`  Status: ${data.status}`);
      console.log(`  Paired: ${data.paired}`);
      console.log(`  Version: ${data.version}`);
      break;
    }
    case 'inbox': {
      const data = await req('GET', '/api/items?limit=20');
      console.log(`\nInbox (${data.items?.length || 0} items):\n`);
      for (const item of data.items || []) {
        console.log(`  ${item.id.slice(0, 8)}  [${item.status}]  ${item.title || item.sourceUri}`);
        console.log(`           ${item.domain || ''} — ${item.sourceType} — ${item.capturedAt}`);
      }
      break;
    }
    case 'item': {
      if (!args[0]) { console.log('Usage: bridge item <id>'); break; }
      const data = await req('GET', `/api/items/${args[0]}`);
      console.log(JSON.stringify(data, null, 2));
      break;
    }
    case 'approvals': {
      const data = await req('GET', '/api/approvals?decision=pending');
      console.log(`\nPending Approvals (${data.approvals?.length || 0}):\n`);
      for (const a of data.approvals || []) {
        console.log(`  ${a.id.slice(0, 8)}  [${a.actionClass}]  ${a.domainScope || 'global'}`);
      }
      break;
    }
    case 'approve': {
      if (!args[0]) { console.log('Usage: bridge approve <id>'); break; }
      const data = await req('POST', `/api/approvals/${args[0]}/respond`, { decision: 'allow_once' });
      console.log('Approved:', data);
      break;
    }
    case 'deny': {
      if (!args[0]) { console.log('Usage: bridge deny <id>'); break; }
      const data = await req('POST', `/api/approvals/${args[0]}/respond`, { decision: 'deny' });
      console.log('Denied:', data);
      break;
    }
    case 'artifacts': {
      const data = await req('GET', '/api/items?status=built&limit=50');
      console.log('\nBuilt Artifacts:\n');
      for (const item of data.items || []) {
        console.log(`  ${item.id.slice(0, 8)}  ${item.title || item.sourceUri}`);
      }
      break;
    }
    default:
      console.log(`
Agent Browser Bridge CLI

Commands:
  status      Show bridge connection status
  inbox       List captured items
  item <id>   Get item details
  approvals   List pending approvals
  approve <id> Approve an item
  deny <id>   Deny an item
  artifacts   List built artifacts

Environment:
  BRIDGE_URL    Bridge URL (default: ${BRIDGE_BASE_URL})
  BRIDGE_TOKEN  Access token from pairing
      `);
  }
}

main().catch(err => { console.error('Error:', err.message); process.exit(1); });
