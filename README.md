# Nutrition Agent

An open-source, research-backed nutrition coaching MCP server. Installs on Claude, ChatGPT, Gemini, or any MCP-compatible AI client. All user data stays local.

## Quickstart

```bash
git clone https://github.com/YOUR_USERNAME/nutrition-agent.git
cd nutrition-agent
npm install
npm run build
```

Add to Claude Desktop (`~/Library/Application Support/Claude/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "nutrition-agent": {
      "command": "node",
      "args": ["/path/to/nutrition-agent/packages/mcp-server/dist/index.js"]
    }
  }
}
```

Then tell Claude: **"Set up my nutrition profile"** and follow the conversation.

## What it does

- Tracks your physiological state in real time (digestion, recovery, macro budget)
- Gives tactical, research-backed recommendations — not generic advice
- Adjusts protein targets by age (anabolic resistance protocols from ISSN research)
- Reacts to HRV and sleep data from your wearable
- Works with any LLM — Claude, ChatGPT, Gemini

## Self-hosting on QNAP

See [QNAP Setup](docs/qnap-setup.md) for deployment instructions.

## Contributing

PRs welcome. All nutrition rules in `data/knowledge-bundle.json` must include a `source` field citing the research.

## License

MIT
