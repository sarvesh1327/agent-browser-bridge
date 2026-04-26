import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import { BRIDGE_BASE_URL } from '@agent-bridge/common';
import { requiredSectionsBlurb, proposalTemplateMarkdown } from './proposals.js';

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
    throw new McpError(ErrorCode.InternalError, err.error || `Bridge request failed: ${resp.status}`);
  }
  return resp.json();
}

const MCP_TOOLS = [
  {
    name: 'saved_items_list',
    description: 'List captured items from the browser bridge inbox. Optionally filter by status.',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['new', 'classified', 'proposed', 'built', 'archived'], description: 'Filter by item status' },
        limit: { type: 'number', description: 'Max items to return (default 20)' },
      },
    },
    handler: async (args: any) => {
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
      type: 'object',
      properties: { itemId: { type: 'string', description: 'Item UUID' } },
      required: ['itemId'],
    },
    handler: async (args: any) => bridgeRequest('GET', `/api/items/${args.itemId}`),
  },
  {
    name: 'saved_items_rank',
    description: 'Classify and score an item to rank it.',
    inputSchema: {
      type: 'object',
      properties: { itemId: { type: 'string', description: 'Item UUID to classify/score' } },
      required: ['itemId'],
    },
    handler: async (args: any) => bridgeRequest('POST', `/api/items/${args.itemId}/classify`),
  },
  {
    name: 'proposal_create_note',
    description: 'Create a note proposal from a captured item.',
    inputSchema: {
      type: 'object',
      properties: { itemId: { type: 'string' } },
      required: ['itemId'],
    },
    handler: async (args: any) =>
      bridgeRequest('POST', `/api/items/${args.itemId}/proposals`, { proposalType: 'note' }),
  },
  {
    name: 'proposal_create_research_brief',
    description: 'Create a research brief proposal from a captured item.',
    inputSchema: {
      type: 'object',
      properties: { itemId: { type: 'string' } },
      required: ['itemId'],
    },
    handler: async (args: any) =>
      bridgeRequest('POST', `/api/items/${args.itemId}/proposals`, { proposalType: 'research_brief' }),
  },
  {
    name: 'proposal_create_skill',
    description: 'Create a skill proposal from a captured item.',
    inputSchema: {
      type: 'object',
      properties: { itemId: { type: 'string' } },
      required: ['itemId'],
    },
    handler: async (args: any) =>
      bridgeRequest('POST', `/api/items/${args.itemId}/proposals`, { proposalType: 'skill' }),
  },
  {
    name: 'proposal_create_project_seed',
    description: 'Create a project seed proposal from a captured item.',
    inputSchema: {
      type: 'object',
      properties: { itemId: { type: 'string' } },
      required: ['itemId'],
    },
    handler: async (args: any) =>
      bridgeRequest('POST', `/api/items/${args.itemId}/proposals`, { proposalType: 'project_seed' }),
  },
  {
    name: 'proposal_create_custom',
    description: `Create a custom proposal authored by the agent.\n\nRequired markdown sections by proposalType:\n${requiredSectionsBlurb()}`,
    inputSchema: {
      type: 'object',
      properties: {
        itemId: { type: 'string' },
        proposalType: {
          type: 'string',
          enum: ['note', 'research_brief', 'skill', 'project_seed']
        },
        title: { type: 'string' },
        specMd: { type: 'string', description: `Markdown spec. Must include required sections:\n${requiredSectionsBlurb()}` },
        rationale: { type: 'string' },
        estimatedEffort: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } }
      },
      required: ['itemId', 'proposalType', 'title', 'specMd']
    },
    handler: async (args: any) =>
      bridgeRequest('POST', `/api/items/${args.itemId}/proposals/custom`, args),
  },
  {
    name: 'proposal_template',
    description: `Return a valid markdown skeleton for a proposalType (use this to avoid missing required sections).\n\nRequired sections:\n${requiredSectionsBlurb()}`,
    inputSchema: {
      type: 'object',
      properties: {
        proposalType: { type: 'string', enum: ['note', 'research_brief', 'skill', 'project_seed'] },
        title: { type: 'string', description: 'Optional title to put in the H1' },
      },
      required: ['proposalType'],
    },
    handler: async (args: any) => ({
      proposalType: args.proposalType,
      templateMd: proposalTemplateMarkdown(args.proposalType, args.title || 'Untitled'),
    }),
  },
  {
    name: 'proposal_validate_custom',
    description: 'Validate a custom proposal spec without creating a proposal.',
    inputSchema: {
      type: 'object',
      properties: {
        proposalType: { type: 'string', enum: ['note', 'research_brief', 'skill', 'project_seed'] },
        title: { type: 'string' },
        specMd: { type: 'string' },
      },
      required: ['proposalType', 'title', 'specMd'],
    },
    handler: async (args: any) =>
      bridgeRequest('POST', '/api/proposals/validate_custom', args),
  },
  {
    name: 'proposal_build',
    description: 'Build an approved artifact proposal.',
    inputSchema: {
      type: 'object',
      properties: { proposalId: { type: 'string' } },
      required: ['proposalId'],
    },
    handler: async (args: any) =>
      bridgeRequest('POST', `/api/proposals/${args.proposalId}/build`),
  },
  {
    name: 'approval_list',
    description: 'List pending approvals.',
    inputSchema: { type: 'object', properties: {} },
    handler: async () => bridgeRequest('GET', '/api/approvals?decision=pending'),
  },
  {
    name: 'artifact_open',
    description: 'Get artifact metadata and file paths. Does NOT execute files.',
    inputSchema: {
      type: 'object',
      properties: { proposalId: { type: 'string' } },
      required: ['proposalId'],
    },
    handler: async (args: any) =>
      bridgeRequest('GET', `/api/proposals/${args.proposalId}/artifacts`),
  },
  {
    name: 'browser_capture_current_page',
    description: 'Informational only: trigger a page capture.',
    inputSchema: { type: 'object', properties: {} },
    handler: async () => ({ message: 'Capture must be triggered by the browser extension after user gesture.' }),
  },
  {
    name: 'browser_capture_selection',
    description: 'Informational only: trigger a selection capture.',
    inputSchema: { type: 'object', properties: {} },
    handler: async () => ({ message: 'Capture must be triggered by the browser extension after user gesture.' }),
  },
  {
    name: 'browser_capture_visible_thread',
    description: 'Informational only: trigger a visible thread capture.',
    inputSchema: { type: 'object', properties: {} },
    handler: async () => ({ message: 'Capture must be triggered by the browser extension after user gesture.' }),
  },
];

class BridgeMcpServer {
  private server: Server;

  constructor() {
    this.server = new Server(
      {
        name: 'agent-browser-bridge',
        version: '0.1.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupToolHandlers();
    
    // Error handling
    this.server.onerror = (error) => console.error('[MCP Error]', error);
    process.on('SIGINT', async () => {
      await this.server.close();
      process.exit(0);
    });
  }

  private setupToolHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: MCP_TOOLS.map(t => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
      })),
    }));

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const tool = MCP_TOOLS.find(t => t.name === request.params.name);
      if (!tool) {
        throw new McpError(
          ErrorCode.MethodNotFound,
          `Unknown tool: ${request.params.name}`
        );
      }

      try {
        const args = request.params.arguments || {};
        const result = await tool.handler(args);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      } catch (error) {
        if (error instanceof McpError) {
          throw error;
        }
        return {
          content: [
            {
              type: 'text',
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    });
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
  }
}

const server = new BridgeMcpServer();
server.run().catch(console.error);
