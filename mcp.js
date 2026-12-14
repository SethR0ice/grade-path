#!/usr/bin/env node
'use strict';
// MCP server (stdio, zero dependencies) so an AI assistant can answer
// "what should I do next to get a B?" from your real Canvas data. Read-only.
const readline = require('readline');
const { plan } = require('./lib/plan');
const canvas = require('./lib/canvas');

const TOOLS = {
  list_courses: {
    description: 'Your active Canvas courses with current grade and course id.',
    inputSchema: { type: 'object', properties: {} },
    run: () => canvas.courses(),
  },
  grade_plan: {
    description: 'Grade math for one course: where the grade ends up if nothing else is done, every unfinished item (including partly done external-tool work like zyBooks) ranked by grade points per hour, and with a target (e.g. 80) the shortest list of items that reaches it.',
    inputSchema: { type: 'object', properties: { course_id: { type: 'number' }, target: { type: 'number' } }, required: ['course_id'] },
    run: async ({ course_id, target }) => plan(await canvas.groups(course_id), { target }),
  },
};

const send = msg => process.stdout.write(JSON.stringify(msg) + '\n');

async function handle({ id, method, params }) {
  if (method === 'initialize') return send({ jsonrpc: '2.0', id, result: { protocolVersion: (params && params.protocolVersion) || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'grade-path', version: require('./package.json').version } } });
  if (id === undefined) return; // notifications
  if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
  if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: Object.entries(TOOLS).map(([name, t]) => ({ name, description: t.description, inputSchema: t.inputSchema })) } });
  if (method === 'tools/call') {
    const tool = TOOLS[params && params.name];
    if (!tool) return send({ jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool: ${params && params.name}` } });
    try {
      const data = await tool.run((params && params.arguments) || {});
      return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] } });
    } catch (e) {
      return send({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: e.message }] } });
    }
  }
  send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
}

readline.createInterface({ input: process.stdin }).on('line', raw => {
  const line = raw.replace(/^﻿/, '');
  if (!line.trim()) return;
  let req;
  try { req = JSON.parse(line); } catch (_) { return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
  handle(req).catch(e => send({ jsonrpc: '2.0', id: req.id ?? null, error: { code: -32603, message: e.message } }));
});
