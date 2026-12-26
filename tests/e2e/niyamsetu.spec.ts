// Playwright E2E specification for NIYAMSETU – SITE TRUST
// Run against the live dev server (http://localhost:3000) with Playwright installed.

export const E2E_SCENARIO_SPEC = [
  {
    name: 'Public site renders top bar contract and synthetic sandbox entry',
    route: '/',
    assertions: ['NIYAMSETU', 'Verify What Matters. Share Only What Is Authorized.'],
  },
  {
    name: 'Worker portal builds and verifies selective disclosure presentation',
    route: '/portal/worker',
    assertions: ['Selective Disclosure Presentation Builder', 'Verifier Decision: ACCEPT'],
  },
  {
    name: 'Auditor portal runs all 13 security and privacy verification scenarios',
    route: '/portal/auditor',
    assertions: ['Run All 13 Test Scenarios', 'SCN-01', 'SCN-13'],
  },
  {
    name: 'API docs page loads OpenAPI 3.1 specification from /api/openapi.json',
    route: '/api-docs',
    assertions: ['OpenAPI 3.1.0 Specification', '/api/demo/data-requests'],
  },
];
