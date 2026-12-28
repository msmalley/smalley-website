// The MCP endpoint, answering both eras of the protocol on one URL, after the
// pattern in moddable-tools:
//
//   Modern (2026-07-28): stateless. Each request carries its protocol version
//   and client capabilities in params._meta, mirrored in the MCP-Protocol-
//   Version and Mcp-Method headers, which must agree with the body.
//   Legacy (2025-03-26): an initialize handshake, then plain JSON-RPC.
//
// A request with the modern _meta, or a modern version header, is modern;
// anything else is legacy.
import { TOOLS, callTool } from './tools.js'

export const MODERN_VERSIONS = ['2026-07-28']
export const LEGACY_VERSION = '2025-03-26'
export const SUPPORTED_VERSIONS = [...MODERN_VERSIONS, LEGACY_VERSION]
export const SERVER_INFO = { name: 'smalley-profile', version: '0.1.0' }

const META_VERSION = 'io.modelcontextprotocol/protocolVersion'
const META_CAPABILITIES = 'io.modelcontextprotocol/clientCapabilities'
const META_CLIENT_INFO = 'io.modelcontextprotocol/clientInfo'
const HEADER_MISMATCH = -32020
const UNSUPPORTED_VERSION = -32022
const LIST_TTL_MS = 60 * 60 * 1000

const CAPABILITIES = { tools: { listChanged: false } }
const INSTRUCTIONS = 'Mark Smalley, engineering leader (CTO, Head of Engineering, RegTech, DevRel), based in West Yorkshire, UK. '
  + 'get_availability says what he is looking for; search_experience and get_profile give the evidence; '
  + 'match_role scores a job description against his public CVs; request_intro asks for a conversation, which Mark reads himself.'

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

export async function handleMcp(request, env, ctx) {
  let body
  try {
    body = await request.json()
  } catch {
    return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400)
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Send one JSON-RPC message per POST' } }, 400)
  }
  return isModern(request, body) ? modern(request, env, ctx, body) : legacy(request, env, ctx, body)
}

function isModern(request, body) {
  if (body.method === 'initialize') return false
  if (body.params?._meta?.[META_VERSION] !== undefined) return true
  const header = request.headers.get('MCP-Protocol-Version')
  return header !== null && header >= MODERN_VERSIONS[0]
}

function discoverDocument() {
  return { supportedVersions: SUPPORTED_VERSIONS, capabilities: CAPABILITIES, instructions: INSTRUCTIONS, _meta: { 'io.modelcontextprotocol/serverInfo': SERVER_INFO } }
}

function clientName(request, params) {
  const info = params?._meta?.[META_CLIENT_INFO] || params?.clientInfo
  const name = info?.name ? `${info.name}${info.version ? ' ' + info.version : ''}` : (request.headers.get('User-Agent') || 'unknown')
  return name.slice(0, 120)
}

// tools/list and tools/call, shared by both eras. Returns a result, { error },
// or null for an unknown method.
async function runMethod(method, params, run, structured) {
  if (method === 'tools/list') {
    return { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) }
  }
  if (method === 'tools/call') {
    const result = await callTool(params?.name, params?.arguments, run)
    if (!result) return { error: { code: -32602, message: `Unknown tool: ${params?.name}` } }
    if (structured && !result.isError) {
      try {
        return { ...result, structuredContent: JSON.parse(result.content[0].text) }
      } catch {
        return result
      }
    }
    return result
  }
  return null
}

async function legacy(request, env, ctx, { method, params, id }) {
  const reply = payload => json({ jsonrpc: '2.0', id, ...payload })
  switch (method) {
    case 'initialize':
      return reply({ result: { protocolVersion: LEGACY_VERSION, serverInfo: SERVER_INFO, capabilities: CAPABILITIES, instructions: INSTRUCTIONS } })
    case 'notifications/initialized':
    case 'notifications/cancelled':
      return new Response(null, { status: 202 })
    case 'ping':
      return reply({ result: {} })
    case 'server/discover':
      return reply({ result: discoverDocument() })
  }
  const run = { env, ctx, request, client: clientName(request, params) }
  const outcome = await runMethod(method, params, run, false)
  if (outcome === null) return reply({ error: { code: -32601, message: `Method not found: ${method}` } })
  if (outcome.error) return reply({ error: outcome.error })
  return reply({ result: outcome })
}

async function modern(request, env, ctx, { method, params, id }) {
  const reply = (payload, status = 200) => json({ jsonrpc: '2.0', id: id ?? null, ...payload }, status)
  const refuse = (code, message, data) => reply({ error: data ? { code, message, data } : { code, message } }, 400)

  const version = params?._meta?.[META_VERSION]
  const headerVersion = request.headers.get('MCP-Protocol-Version')
  if (version === undefined) return refuse(HEADER_MISMATCH, `Header mismatch: the body carries no _meta["${META_VERSION}"]`)
  if (headerVersion !== version) return refuse(HEADER_MISMATCH, `Header mismatch: MCP-Protocol-Version '${headerVersion}' does not match body '${version}'`)
  if (!MODERN_VERSIONS.includes(version)) {
    return refuse(UNSUPPORTED_VERSION, `Unsupported protocol version (this server speaks ${SUPPORTED_VERSIONS.join(' and ')})`, { supported: SUPPORTED_VERSIONS, requested: version })
  }
  if (request.headers.get('Mcp-Method') !== method) return refuse(HEADER_MISMATCH, 'Header mismatch: Mcp-Method must match the body method')
  if (method === 'tools/call' && request.headers.get('Mcp-Name') !== params?.name) {
    return refuse(HEADER_MISMATCH, 'Header mismatch: Mcp-Name must match the tool name')
  }
  if (params?._meta?.[META_CAPABILITIES] === undefined) return refuse(-32602, `Invalid params: _meta["${META_CAPABILITIES}"] is required`)
  if (id === undefined) return new Response(null, { status: 202 })

  let outcome
  if (method === 'server/discover') outcome = discoverDocument()
  else if (method === 'ping') outcome = {}
  else outcome = await runMethod(method, params, { env, ctx, request, client: clientName(request, params) }, true)

  if (outcome === null) return reply({ error: { code: -32601, message: `Method not found: ${method}` } }, 404)
  if (outcome.error) return reply({ error: outcome.error })
  const result = { resultType: 'complete', ...outcome }
  if (method === 'tools/list' || method === 'server/discover') Object.assign(result, { ttlMs: LIST_TTL_MS, cacheScope: 'public' })
  return reply({ result })
}
