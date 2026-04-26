// ─── Bridge defaults ─────────────────────────────────────────────────────────

export const DEFAULT_BRIDGE_HOST = '127.0.0.1';
export const DEFAULT_BRIDGE_PORT = 24842;
export const BRIDGE_BASE_URL = `http://${DEFAULT_BRIDGE_HOST}:${DEFAULT_BRIDGE_PORT}`;

// ─── Pairing ─────────────────────────────────────────────────────────────────

export const PAIRING_CODE_LENGTH = 6;
export const PAIRING_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes

// ─── Token ───────────────────────────────────────────────────────────────────

export const ACCESS_TOKEN_BYTES = 32;

// ─── Scoring weights ─────────────────────────────────────────────────────────

export const SCORE_WEIGHTS = {
  actionability: 0.30,
  reproducibility: 0.20,
  novelty: 0.20,
  credibility: 0.20,
  personalFit: 0.10,
  hypePenalty: -0.25,
} as const;

// ─── Score thresholds ────────────────────────────────────────────────────────

export const SCORE_THRESHOLDS = {
  projectSeed: 4.2,
  skillOrBrief: 3.4,
  note: 2.5,
  // Below 2.5 → ignore/archive
} as const;

// ─── V0 blocked action classes ───────────────────────────────────────────────

export const V0_BLOCKED_ACTIONS = [
  'click',
  'navigate',
  'submit',
  'post',
  'dm',
  'purchase',
  'sign_transaction',
] as const;

export const V0_ALLOWED_ACTIONS = ['read', 'extract', 'draft'] as const;

// ─── Capture limits ──────────────────────────────────────────────────────────

export const MAX_RAW_TEXT_LENGTH = 200_000;

// ─── Artifact workspace ──────────────────────────────────────────────────────

export const DEFAULT_WORKSPACE_DIR = './workspace';

// ─── Proposal required sections (custom proposals) ───────────────────────────

export const REQUIRED_PROPOSAL_SECTIONS = {
  note: ['## Source', '## Summary'],
  research_brief: ['## Question or Idea', '## Source Context', '## Unknowns'],
  skill: ['## When to Use', '## Inputs', '## Procedure', '## Guardrails', '## Tests/Checks'],
  // Includes extra sections requested for roadmap ergonomics:
  // Constraints + Acceptance Criteria are mandatory for project_seed custom proposals.
  project_seed: [
    '## Goal',
    '## Motivation',
    '## Implementation Tasks',
    '## Expected Demo',
    '## Constraints',
    '## Acceptance Criteria',
  ],
} as const;
