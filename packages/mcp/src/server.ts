/**
 * MCP Server for Agent Browser Bridge.
 * 
 * Exposes bridge capabilities as MCP tools for local agent harnesses
 * (Hermes, OpenClaw, Claude Desktop, Cursor).
 * 
 * Uses the same policy engine as the HTTP API — MCP tools never bypass approval.
 */

import { BRIDGE_BASE_URL } from '@agent-bridge/common';

const bridgeUrl = process.env.BRIDGE_URL || BRIDGE_BASE_URL;
let accessToken = process.env.BRIDGE_TOKEN || '';

/** Helper to make authenticated requests to the bridge */
async function bridgeRequest(method: string, path: string, body?: unknown) {
  const resp = await fetch(`${bridgeUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${accessToken}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: resp.statusText }));
    throw new Error(err.error || `Bridge request failed: ${resp.status}`);
  }
  return resp.json();
}

// ─── Tool definitions ────────────────────────────────────────────────────────

export const MCP_TOOLS = [
  {
    name: 'saved_items_list',
    description: 'List captured items from the browser bridge inbox. Optionally filter by status.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        status: { type: 'string', enum: ['new', 'classified', 'proposed', 'built', 'archived'], description: 'Filter by item status' },
        limit: { type: 'number', description: 'Max items to return (default 20)' },
      },
    },
    handler: async (args: { status?: string; limit?: number }) => {
      const params = new URLSearchParams();
      if (args.status) params.set('status', args.status);
      if (args.limit) params.set('limit', String(args.limit));
      return bridgeRequest('GET', `/api/items?${params}`);
    },
  },
  {
    name: 'saved_item_get',
    description: 'Get a single captured item with its classification and score.',
    inputSchema: {
      type: 'object' as const,
      properties: { itemId: { type: 'string', description: 'Item UUID' } },
      required: ['itemId'],
    },
    handler: async (args: { itemId: string }) => bridgeRequest('GET', `/api/items/${args.itemId}`),
  },
  {
    name: 'saved_items_rank',
    description: 'Classify and score an item to rank it.',
    inputSchema: {
      type: 'object' as const,
      properties: { itemId: { type: 'string', description: 'Item UUID to classify/score' } },
      required: ['itemId'],
    },
    handler: async (args: { itemId: string }) => bridgeRequest('POST', `/api/items/${args.itemId}/classify`),
  },
  {
    name: 'proposal_create_note',
    description: 'Create a note proposal from a captured item.',
    inputSchema: {
      type: 'object' as const,
      properties: { itemId: { type: 'string' } },
      required: ['itemId'],
    },
    handler: async (args: { itemId: string }) =>
      bridgeRequest('POST', `/api/items/${args.itemId}/proposals`, { proposalType: 'note' }),
  },
  {
    name: 'proposal_create_research_brief',
    description: 'Create a research brief proposal from a captured item.',
    inputSchema: {
      type: 'object' as const,
      properties: { itemId: { type: 'string' } },
      required: ['itemId'],
    },
    handler: async (args: { itemId: string }) =>
      bridgeRequest('POST', `/api/items/${args.itemId}/proposals`, { proposalType: 'research_brief' }),
  },
  {
    name: 'proposal_create_skill',
    description: 'Create a skill proposal from a captured item.',
    inputSchema: {
      type: 'object' as const,
      properties: { itemId: { type: 'string' } },
      required: ['itemId'],
    },
    handler: async (args: { itemId: string }) =>
      bridgeRequest('POST', `/api/items/${args.itemId}/proposals`, { proposalType: 'skill' }),
  },
  {
    name: 'proposal_create_project_seed',
    description: 'Create a project seed proposal from a captured item.',
    inputSchema: {
      type: 'object' as const,
      properties: { itemId: { type: 'string' } },
      required: ['itemId'],
    },
    handler: async (args: { itemId: string }) =>
      bridgeRequest('POST', `/api/items/${args.itemId}/proposals`, { proposalType: 'project_seed' }),
  },
  {
    name: 'proposal_build',
    description: 'Build an approved artifact proposal.',
    inputSchema: {
      type: 'object' as const,
      properties: { proposalId: { type: 'string' } },
      required: ['proposalId'],
    },
    handler: async (args: { proposalId: string }) =>
      bridgeRequest('POST', `/api/proposals/${args.proposalId}/build`),
  },
  {
    name: 'approval_list',
    description: 'List pending approvals.',
    inputSchema: { type: 'object' as const, properties: {} },
    handler: async () => bridgeRequest('GET', '/api/approvals?decision=pending'),
  },
  {
    name: 'artifact_open',
    description: 'Get artifact metadata and file paths. Does NOT execute files.',
    inputSchema: {
      type: 'object' as const,
      properties: { proposalId: { type: 'string' } },
      required: ['proposalId'],
    },
    handler: async (args: { proposalId: string }) =>
      bridgeRequest('GET', `/api/proposals/${args.proposalId}`),
  },
  {
    name: 'browser_capture_current_page',
    description: 'Trigger a page capture via the extension (requires user gesture in browser).',
    inputSchema: { type: 'object' as const, properties: {} },
    handler: async () => ({ message: 'Page capture must be triggered via extension popup — use the Chrome extension UI.' }),
  },
  {
    name: 'browser_capture_selection',
    description: 'Trigger a selection capture via the extension (requires user gesture in browser).',
    inputSchema: { type: 'object' as const, properties: {} },
    handler: async () => ({ message: 'Selection capture must be triggered via extension context menu.' }),
  },
  {
    name: 'browser_capture_visible_thread',
    description: 'Trigger a visible thread capture via the extension (requires user gesture).',
    inputSchema: { type: 'object' as const, properties: {} },
    handler: async () => ({ message: 'Thread capture must be triggered via extension popup.' }),
  },
];

/**
 * Start MCP server with stdio transport.
 * Compatible with MCP SDK or standalone.
 */
export async function startMcpServer() {
  // Simple stdio-based MCP server
  process.stdin.setEncoding('utf-8');
  let buffer = '';

  process.stdin.on('data', (chunk: string) => {
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      if (line.trim()) handleMcpMessage(line.trim());
    }
  });

  // Send server info
  sendMcpResponse({
    jsonrpc: '2.0',
    method: 'notifications/initialized',
    params: { serverName: 'agent-browser-bridge', version: '0.1.0' },
  });
}

async function handleMcpMessage(raw: string) {
  try {
    const msg = JSON.parse(raw);
    if (msg.method === 'tools/list') {
      sendMcpResponse({
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          tools: MCP_TOOLS.map(t => ({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema,
          })),
        },
      });
    } else if (msg.method === 'tools/call') {
      const tool = MCP_TOOLS.find(t => t.name === msg.params.name);
      if (!tool) {
        sendMcpResponse({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: `Unknown tool: ${msg.params.name}` } });
        return;
      }
      const result = await tool.handler(msg.params.arguments || {});
      sendMcpResponse({ jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] } });
    } else if (msg.method === 'initialize') {
      sendMcpResponse({
        jsonrpc: '2.0', id: msg.id,
        result: { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'agent-browser-bridge', version: '0.1.0' } },
      });
    }
  } catch (err) {
    console.error('MCP error:', err);
  }
}

function sendMcpResponse(msg: any) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

// Auto-start if run directly
startMcpServer();
