# Aether AI

A mobile-first, multi-model AI workspace. The frontend is React + TypeScript + Vite; the API and durable background jobs run on Cloudflare Workers.

## Studios and model routing

### Chat and coding intelligence
- General chat keeps Gemini, Groq, OpenAI, Claude and Grok adapters.
- Coding and app-building prompts are routed to **Qwen3 Coder** first and **DeepSeek V3.2** second through OpenRouter.
- App Studio uses the same coding specialists, then falls back to Gemini and Groq.
- App generation creates a single coherent Vite + React + TypeScript project, one file at a time. JSON files are parsed before accepting them, entrypoint contracts are checked, and failed outputs are retried.
- The generated Android target wraps the same web app with Capacitor; it does not create a second competing app implementation.

The App Studio workflow is informed by the open-source [bolt.diy](https://github.com/stackblitz-labs/bolt.diy) browser-based full-stack builder and its multi-provider architecture. Aether does not vendor or embed the bolt.diy codebase.

### AI Video Studio
- **Agnes Video 2.5 Flash** remains available as the existing provider.
- **LTX-2.3 22B** is available through fal.ai for text-to-video with synchronized audio support.
- **Wan 2.7** is available through fal.ai for text-to-video and multi-shot prompts.
- Jobs are submitted to the provider queue and polled by a Cloudflare Durable Object, so the browser can close while a render continues.
- Auto chooses LTX when `FAL_API_KEY` is configured; otherwise it uses Agnes. Wan can be selected manually.

Hosted video inference is not free by default. fal.ai and Agnes may charge per generation; check current pricing and quotas before submitting a job.

### 3D and world-model research
Aether's video pipeline now supports high-quality 3D-animation prompts through LTX and Wan. For true persistent 3D worlds rather than an MP4:
- [HY-World 2.0](https://github.com/Tencent-Hunyuan/HY-World-2.0) generates editable meshes and 3D Gaussian Splatting worlds from text/images, but is a separate GPU-heavy 3D-world pipeline, not a video endpoint.
- [WorldCrafter](https://github.com/TencentARC/WorldCrafter) provides camera-controlled, 3D-aware scene video generation and has an open inference/demo stack. It needs a dedicated GPU inference host; it cannot run inside a Cloudflare Worker.
- [HunyuanWorld-Voyager](https://github.com/Tencent-Hunyuan/HunyuanWorld-Voyager) produces world-consistent RGB-D video and 3D reconstruction, but its published inference requirement is at least 60 GB GPU memory.
- [Hunyuan3D-2.1](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1) creates textured 3D assets from images; it is not a video generator.

These 3D world models are documented as integration candidates, not advertised as live Aether providers until a GPU inference endpoint is configured. Cloudflare Workers are orchestration, not a GPU runtime.

## Setup

Requires Node.js 20+.

```bash
npm install
npm run dev
```

Local full-stack Worker preview:

```bash
npm run build
npx wrangler dev
```

## Configure keys

Authenticate Wrangler, then add only the keys for providers you want to use:

```bash
npx wrangler login
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put GROQ_API_KEY
npx wrangler secret put AGNES_API_KEY
npx wrangler secret put FAL_API_KEY
```

- `OPENROUTER_API_KEY`: Qwen3 Coder and DeepSeek V3.2 for coding/app generation.
- `GEMINI_API_KEY` and `GROQ_API_KEY`: app-generation fallbacks and chat.
- `FAL_API_KEY`: LTX-2.3 and Wan 2.7 video inference.
- `AGNES_API_KEY`: existing Agnes Video 2.5 Flash provider.

Optional model overrides in `wrangler.toml`:
- `APP_MODEL_PRIMARY` (default `qwen/qwen3-coder`)
- `APP_MODEL_FALLBACK` (default `deepseek/deepseek-v3.2`)
- `GEMINI_MODEL`, `GROQ_MODEL`, `OPENAI_MODEL`, `ANTHROPIC_MODEL`, `GROK_MODEL`

Never commit API keys or put them in frontend code. All provider credentials stay in Worker secrets.

## Deploy

```bash
npm run build
npm run deploy
```

Cloudflare's free plan can host the application and orchestrate asynchronous jobs within its limits. Third-party model inference, storage and GPU hosting may have separate charges and quotas.

## Current limitations
- The 3D world-model repositories listed above need a dedicated GPU host and are not yet exposed as one-click model choices in the UI.
- The generated React project is exported as source files; a secure in-browser runtime/build sandbox is still needed for live execution of arbitrary generated React projects.
- Research mode is a request flag/UI affordance; the Obscura research bridge is not connected yet.
- Pi agent runtime is not connected yet.
- Chat history is stored in browser localStorage, not synced between devices.
- Add user authentication and rate limiting before public launch.

## Upstream repositories
- [bolt.diy](https://github.com/stackblitz-labs/bolt.diy) — open-source full-stack AI app builder.
- [Qwen Code](https://github.com/QwenLM/qwen-code) — open-source coding agent framework.
- [HY-World 2.0](https://github.com/Tencent-Hunyuan/HY-World-2.0) — persistent 3D world generation and reconstruction.
- [WorldCrafter](https://github.com/TencentARC/WorldCrafter) — 3D-aware camera-controlled video world model.
- [HunyuanWorld-Voyager](https://github.com/Tencent-Hunyuan/HunyuanWorld-Voyager) — RGB-D video and 3D scene reconstruction.
- [LTX-Video](https://github.com/Lightricks/LTX-Video) — open video-generation model family.
- [Wan 2.2](https://github.com/Wan-Video/Wan2.2) — open video-generation model family.
