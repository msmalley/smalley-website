// mcp.smalley.my: Mark Smalley's public profile as an MCP server.
//
//   POST /mcp               MCP (2026-07-28 and 2025-03-26)
//   GET  /mcp/server-card   MCP Server Card (SEP-2127)
//   GET  /                  what this is, in plain text
import { handleMcp, SERVER_INFO, MODERN_VERSIONS, LEGACY_VERSION } from './mcp.js'
import { TOOLS } from './tools.js'

const ORIGIN = 'https://mcp.smalley.my'

function serverCard() {
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
    name: 'my.smalley/mark',
    title: 'Mark Smalley',
    version: SERVER_INFO.version,
    description: 'Ask about Mark Smalley, engineering leader: availability, experience, job fit scoring and intro requests.',
    websiteUrl: 'https://smalley.my/',
    repository: { url: 'https://github.com/msmalley/smalley-website', source: 'github', subfolder: 'mcp/profile' },
    remotes: [{ type: 'streamable-http', url: `${ORIGIN}/mcp`, supportedProtocolVersions: [...MODERN_VERSIONS, LEGACY_VERSION] }],
  }
}

function landing() {
  return [
    '# Mark Smalley, as an MCP server',
    '',
    'Connect an MCP client to https://mcp.smalley.my/mcp (streamable HTTP, no key needed).',
    '',
    '## Tools',
    ...TOOLS.map(t => `- ${t.name}: ${t.description}`),
    '',
    'Server card: https://mcp.smalley.my/mcp/server-card',
    'Human-readable site: https://smalley.my/',
    'Requests to request_intro are read by Mark himself. Nothing is sent automatically.',
    '',
  ].join('\n')
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url)

    if (pathname === '/mcp' && request.method === 'POST') return handleMcp(request, env, ctx)
    if (pathname === '/mcp' && request.method === 'GET') {
      return new Response('This MCP endpoint takes POST requests (streamable HTTP, stateless).', { status: 405, headers: { Allow: 'POST' } })
    }
    if (pathname === '/mcp/server-card' || pathname === '/.well-known/mcp/server-card.json') {
      return new Response(JSON.stringify(serverCard(), null, 2), {
        headers: { 'Content-Type': 'application/mcp-server-card+json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=3600' },
      })
    }
    if (pathname === '/' && request.method === 'GET') {
      return new Response(landing(), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } })
    }
    return new Response('Not found', { status: 404 })
  },
}
