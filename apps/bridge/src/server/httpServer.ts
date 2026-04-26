import express from 'express';
import cors from 'cors';
import type Database from 'better-sqlite3';
import { createPairingRoutes } from './routes/pairing.js';
import { createCaptureRoutes } from './routes/captures.js';
import { createItemRoutes } from './routes/items.js';
import { createProposalRoutes } from './routes/proposals.js';
import { createApprovalRoutes } from './routes/approvals.js';
import { createClientAdminRoutes } from './routes/clients.js';
import { authMiddleware } from '../auth/tokens.js';
import { requestIdMiddleware, errorHandler } from './middleware.js';
import { PairingManager } from '../auth/pairing.js';
import { AuditLogger } from '../audit/auditLogger.js';
import { PolicyEngine } from '../policies/policyEngine.js';
import * as repos from '../db/repositories/index.js';
import { createWebhookDispatcher } from './webhooks.js';

export function createServer(db: Database.Database, workspaceDir: string): express.Express {
  const app = express();

  // Core middleware
  app.use(express.json({ limit: '1mb' }));
  app.use(requestIdMiddleware);
  app.use(cors({
    origin: (origin, callback) => {
      // Allow Chrome extension origins and no-origin (same-machine)
      if (!origin || origin.startsWith('chrome-extension://') || origin === 'http://127.0.0.1') {
        callback(null, true);
      } else {
        callback(new Error('Origin not allowed'));
      }
    },
    credentials: true,
  }));

  // Create repositories
  const itemsRepo = new repos.ItemsRepository(db);
  const classificationsRepo = new repos.ClassificationsRepository(db);
  const scoresRepo = new repos.ScoresRepository(db);
  const proposalsRepo = new repos.ProposalsRepository(db);
  const approvalsRepo = new repos.ApprovalsRepository(db);
  const artifactsRepo = new repos.ArtifactsRepository(db);
  const runsRepo = new repos.RunsRepository(db);
  const pairedClientsRepo = new repos.PairedClientsRepository(db);

  // Shared services
  const pairingManager = new PairingManager(pairedClientsRepo);
  const auditLogger = new AuditLogger(db);
  const policyEngine = new PolicyEngine();
  const webhookDispatch = createWebhookDispatcher(db, auditLogger, pairingManager.getBridgeId());

  // Health check (no auth required)
  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      paired: pairingManager.isPaired(),
      version: '0.1.0',
    });
  });

  // Pairing routes (no auth required)
  app.use('/pair', createPairingRoutes(pairingManager, auditLogger));

  // Auth middleware for /api/* routes
  app.use('/api', authMiddleware(pairingManager));

  // API routes (auth required)
  app.use('/api', createCaptureRoutes(itemsRepo, auditLogger, webhookDispatch));
  app.use('/api', createItemRoutes(itemsRepo, classificationsRepo, scoresRepo, auditLogger));
  app.use('/api', createProposalRoutes(
    proposalsRepo, itemsRepo, classificationsRepo, scoresRepo,
    approvalsRepo, artifactsRepo, auditLogger, policyEngine, workspaceDir
  ));
  // Record MCP tool calls (best-effort) for audit visibility
  app.use('/api', (req, _res, next) => {
    const client = (req as any).pairedClient as { client_type?: string } | undefined;
    if (client?.client_type === 'mcp_agent') {
      auditLogger.log('mcp_tool_called', 'mcp_agent', { metadata: { method: req.method, path: req.path } });
    }
    next();
  });
  app.use('/api', createApprovalRoutes(approvalsRepo, proposalsRepo, itemsRepo, auditLogger, webhookDispatch, workspaceDir));
  app.use('/api', createClientAdminRoutes(pairedClientsRepo, auditLogger));

  // Error handler
  app.use(errorHandler);

  return app;
}
