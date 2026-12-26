#!/usr/bin/env node
const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { ListToolsRequestSchema } = require('@modelcontextprotocol/sdk/types.js');

async function main() {
  const server = new Server(
    {
      name: 'SampleAutomationStudioTestServer',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [
        {
          name: 'echo_message',
          description: 'Echoes back a given test message to verify tool discovery.',
          inputSchema: {
            type: 'object',
            properties: {
              message: { type: 'string', description: 'The text message to echo' },
            },
            required: ['message'],
          },
        },
        {
          name: 'calculate_sum',
          description: 'Adds two numbers together to test numerical schema parameters.',
          inputSchema: {
            type: 'object',
            properties: {
              a: { type: 'number', description: 'First operand' },
              b: { type: 'number', description: 'Second operand' },
            },
            required: ['a', 'b'],
          },
        },
      ],
    };
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('[SAMPLE MCP SERVER ERROR]', err);
  process.exit(1);
});
