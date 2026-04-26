import type { PolicyRequest, PolicyDecision } from '@agent-bridge/common';
import { V0_BLOCKED_ACTIONS } from '@agent-bridge/common';
import { containsSensitiveFields } from './promptInjection.js';

/**
 * Central policy engine — the safety module that gates every action.
 *
 * v0 rules:
 * - Allow read/extract with proper source
 * - Allow draft for local artifact proposals
 * - Deny click/navigate/submit/post/dm/purchase/sign_transaction
 * - Deny payloads containing sensitive fields
 */
export class PolicyEngine {
  evaluate(request: PolicyRequest): PolicyDecision {
    // Check for sensitive fields in payload
    if (request.payload && containsSensitiveFields(request.payload)) {
      return {
        kind: 'deny',
        reason: 'Payload contains sensitive fields (cookies, tokens, passwords)',
      };
    }

    // Hard-blocked action classes in v0
    if ((V0_BLOCKED_ACTIONS as readonly string[]).includes(request.actionClass)) {
      return {
        kind: 'deny',
        reason: `Action class "${request.actionClass}" is blocked in v0`,
      };
    }

    // Read and extract are allowed after user gesture
    if (request.actionClass === 'read' || request.actionClass === 'extract') {
      return {
        kind: 'allow',
        reason: `Action class "${request.actionClass}" allowed after user gesture`,
      };
    }

    // Draft actions require approval for artifact writes
    if (request.actionClass === 'draft') {
      return {
        kind: 'requires_approval',
        reason: 'Draft action requires user approval before artifact generation',
        approvalPayload: {
          actionClass: request.actionClass,
          domain: request.domain,
          actor: request.actor,
        },
      };
    }

    // Default deny for unknown action classes
    return {
      kind: 'deny',
      reason: `Unknown action class "${request.actionClass}"`,
    };
  }
}
