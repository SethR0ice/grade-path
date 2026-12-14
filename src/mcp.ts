#!/usr/bin/env node
// MCP server (stdio, zero dependencies) so an AI assistant can answer
// "what should I do next to get a B?" from your real Canvas data. Read-only.
import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { plan } from './plan';
import * as canvas from './canvas';

const VERSION: string = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8')).version;

interface Tool { description: string; inputSchema: object; run: (args: Record<string, unknown>) => Promise<unknown> }

const TOOLS: Record<string, Tool> = {
  list_courses: {
    description: 'Your active Canvas courses with current grade and course id.',
    inputSchema: { type: 'object', properties: {} },
    run: () => canvas.courses(),
  },
  grade_plan: {
    description: 'Grade math for one course: where the grade ends up if nothing else is done, every unfinished item (including partly done external-tool work like zyBooks) ranked by grade points per hour, and with a target (e.g. 80) the shortest list of items that reaches it.',
    inputSchema: { type: 'object', properties: { course_id: { type: 'number' }, target: { type: 'number' } }, required: ['course_id'] },
    run: async ({ course_id, target }) => plan(await canvas.groups(course_id as number), { target: target as number | undefined }),
  },
};

interface Request { jsonrpc: '2.0'; id?: number | string; method: string; params?: { protocolVersion?: string; name?: string; arguments?: Record<string, unknown> } }

const send = (msg: object) => process.stdout.write(JSON.stringify(msg) + '\n');

async function handle({ id, method, params }: Request) {
  if (method === 'initialize') return send({ jsonrpc: '2.0', id, result: { protocolVersion: params?.protocolVersion || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'grade-path', version: VERSION } } });
  if (id === undefined) return; // notifications
  if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
  if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: Object.entries(TOOLS).map(([name, t]) => ({ name, description: t.description, inputSchema: t.inputSchema })) } });
  if (method === 'tools/call') {
    const tool = params?.name ? TOOLS[params.name] : undefined;
    if (!tool) return send({ jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool: ${params?.name}` } });
    try {
      const data = await tool.run(params?.arguments || {});
      return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] } });
    } catch (e) {
      return send({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: (e as Error).message }] } });
    }
  }
  send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
}

createInterface({ input: process.stdin }).on('line', raw => {
  const line = raw.replace(/^﻿/, '');
  if (!line.trim()) return;
  let req: Request;
  try { req = JSON.parse(line); } catch { return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
  handle(req).catch((e: Error) => send({ jsonrpc: '2.0', id: req.id ?? null, error: { code: -32603, message: e.message } }));
});
