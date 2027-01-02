# Aether AI

A mobile-first multi-model AI workspace. The frontend is React + TypeScript + Vite; the API runs in a Cloudflare Worker.

## Included
- Responsive chat UI with local conversation history.\n- App Development Studio: AI-generated web and Android starter projects using Gemini/Groq.\n- AI Video Studio: asynchronous text-to-video jobs through Agnes Video 2.5 Flash (720p).
- Automatic task-aware provider ordering and manual provider selection.
- Gemini, Anthropic Claude, OpenAI and xAI Grok adapters.
- Optional OpenAI-compatible gateway support.
- API keys remain server-side as Worker secrets.

## Run locally
Requires Node.js 20+.

```bash
npm install
npm run dev
```

For a local full-stack Worker preview:
```bash
npm run build
npx wrangler dev
```

## Configure provider keys
Authenticate Wrangler, then add one or more secrets:
```bash
npx wrangler login
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put OPENAI_API_KEY
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put GROK_API_KEY\nnpx wrangler secret put AGNES_API_KEY
```
You do not need to configure all providers. Never commit keys to GitHub or put them in frontend code.

For AI Video Studio, create an Agnes AI account at https://platform.agnes-ai.com/, generate an API key, and add it as the `AGNES_API_KEY` Worker secret. The Studio uses `agnes-video-2.5-flash` at 720P. Agnes currently documents a limited-time free promotion; eligibility and pricing can change, so check the provider console before generating. The API key stays server-side.\n\nOptional model overrides can be set in `wrangler.toml`:
- `GEMINI_MODEL`
- `OPENAI_MODEL`
- `ANTHROPIC_MODEL`
- `GROK_MODEL`\n- `GROQ_MODEL`

## Deploy
```bash
npm run deploy
```

Cloudflare's free plan can host the app within its limits, but third-party model inference is not automatically free. Provider free tiers have their own quotas and can change.

## Current limitations
- Research mode is a request flag/UI affordance only; Obscura is not connected yet.
- Pi agent runtime is not connected yet.
- Chat history is stored in browser localStorage, not synced between devices.
- No user authentication or rate limiting yet. Add both before public launch.
- Routing is heuristic, not benchmark-based.

## Roadmap
1. Secure user accounts, durable chat storage and per-user provider settings.\n2. Add project ZIP export, persistent project storage, and one-click GitHub sync.\n3. Add a managed Android build pipeline and in-browser app preview.
2. Obscura research bridge with source extraction and citations.
3. Pi-based agent/tool runtime with explicit approval for consequential actions.
4. Provider health, quota and latency-aware routing.
