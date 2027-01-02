# Aether AI

A mobile-first multi-model AI workspace. The frontend is React + TypeScript + Vite; the API runs in a Cloudflare Worker.

## Included
- Responsive chat UI with local conversation history.
- App Development Studio: AI-generated web and Android starter projects using Gemini/Groq.
- AI Video Studio: asynchronous text-to-video jobs through Agnes Video 2.5 Flash (720p).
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
npx wrangler secret put GROK_API_KEY
npx wrangler secret put AGNES_API_KEY
npx wrangler secret put OPENROUTER_API_KEY
```
You do not need to configure all providers. Never commit keys to GitHub or put them in frontend code.

For AI Video Studio, create an Agnes AI account at https://platform.agnes-ai.com/, generate an API key, and add it as the `AGNES_API_KEY` Worker secret. The Studio uses `agnes-video-2.5-flash` at 720P. Agnes currently documents a limited-time free promotion; eligibility and pricing can change, so check the provider console before generating. The API key stays server-side.

Optional model overrides can be set in `wrangler.toml`:
- `GEMINI_MODEL`
- `OPENAI_MODEL`
- `ANTHROPIC_MODEL`
- `GROK_MODEL`
- `GROQ_MODEL`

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
1. Secure user accounts, durable chat storage and per-user provider settings.
2. Add project ZIP export, persistent project storage, and one-click GitHub sync.
3. Add a managed Android build pipeline and in-browser app preview.
2. Obscura research bridge with source extraction and citations.
3. Pi-based agent/tool runtime with explicit approval for consequential actions.
4. Provider health, quota and latency-aware routing.


## App and website generation models

App Studio now routes code-generation jobs through:
1. **Gemini 3.8 Flash** first in Auto to avoid silently choosing a metered coding model.
2. **Qwen 3.8 27B on Groq** (`qwen/qwen3.8-27b`) as an explicitly selectable coding engine when `GROQ_API_KEY` is configured.
3. **Groq's configured general model** as the final fallback.

For a self-hosted or separately hosted **Qwen3-Coder-Next** OpenAI-compatible endpoint, configure these Cloudflare Worker values/secrets:
- `APP_MODEL_BASE_URL` — endpoint base URL (the Worker appends `/chat/completions`).
- `APP_MODEL_API_KEY` — endpoint key.
- `APP_MODEL_NAME` — exact model ID accepted by that endpoint.
- `APP_GROQ_MODEL` — optional override for the Groq coding model; defaults to `qwen/qwen3.8-27b`.

Qwen3.8 on Groq is a preview model with metered pricing; do not assume it is free. Availability and free-tier quotas depend on the provider account. Qwen3-Coder-Next is open-weight, but hosting its weights still needs compatible GPU infrastructure. Aether does not download or run large model weights inside a Cloudflare Worker.

## Video and 3D generation workflow

Aether supports two video backends:
- **Agnes hosted video API** — the existing managed video job path; configure `AGNES_API_KEY`.
- **WanGP remote GPU via Streamable HTTP MCP** — configure `WANGP_MCP_URL` (the public HTTPS URL ending in `/mcp`) and, when the MCP server requires bearer authentication, `WANGP_MCP_TOKEN`. Optionally enter an exact installed WanGP `model_type` in Video Studio or set `WANGP_VIDEO_MODEL_TYPE`. Without either override, Aether calls WanGP's `gen_video` template so WanGP uses its configured default video model.

WanGP exposes open video model families including Wan 2.1/2.2, LTX-2.x, Hunyuan Video and other installed engines. Its 3D asset workflows include TRELLIS.2 and Hunyuan3D 2.1, and it also exposes interactive-world generation. Aether uses WanGP's documented MCP tools rather than copying or bundling its model code.

**Important hosting limit:** Cloudflare Workers are orchestration/API infrastructure, not GPU hosts. WanGP must run on a separate computer or cloud GPU machine with the model weights installed. Android can access the Aether UI but cannot run these large diffusion models locally. Keep the MCP server behind trusted HTTPS and proper MCP authentication; the WanGP browser login is not a substitute for MCP authentication. WanGP's own API documentation asks integrated products to disclose WanGP use; this is disclosed in Aether's Video Studio and here.

See [AI model routing and setup](docs/AI-MODEL-ROUTING.md) for the full architecture, setup steps, and current limitations.


## Specialist model routing

- **Qwen3 Coder** (`qwen/qwen3-coder`) and **DeepSeek V3.2** (`deepseek/deepseek-v3.2`) are selectable in Chat and App Studio through OpenRouter.
- Add `OPENROUTER_API_KEY` as a Cloudflare Worker secret to enable them.
- These are explicit, potentially metered selections. Auto chat and App Studio do not silently route to OpenRouter; the existing Gemini/Groq/custom-Qwen path remains the cost-aware default.
- App Studio continues to generate files separately and validate project JSON/entrypoints; its prompt explicitly prohibits replacing the requested product with an unrelated portfolio/profile.

## Live WanGP video model selection

When WanGP MCP is connected, Video Studio requests its installed video-model catalogue through the MCP `wangp_models` tool. The UI offers the actual `model_type` values installed on that host, rather than relying only on a hard-coded model list. Choosing a model sends that exact `model_type` to `wangp_generate`; leaving the selector on Auto uses the host's default `gen_video` template or `WANGP_VIDEO_MODEL_TYPE`.

WanGP currently documents video families such as Wan 2.1/2.2, LTX-2/2.3/2.5, Hunyuan Video 1/1.5 and MiniMax H3. The selector tags models as **3D/world** when their returned metadata or names identify those capabilities. The connected WanGP version and installed weights determine which choices actually appear.

WanGP also has separate 3D asset and interactive-world workflows (including TRELLIS.2 and Hunyuan3D 2.1). Those are not MP4 video models; a dedicated Aether 3D asset workflow with image upload and mesh download remains separate work. Model inference requires the GPU host running WanGP. Aether's Cloudflare Worker and Android interface do not execute GPU weights.
