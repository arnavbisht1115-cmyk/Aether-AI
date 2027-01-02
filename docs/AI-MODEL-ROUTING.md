# Aether AI — Model Routing and Generation Workflows

This document describes the model and workflow integrations in Aether. It distinguishes model weights, orchestration software, and hosted inference providers: they are different things and have different hardware and cost requirements.

## 1. App and website generation

### Default routing

App Studio uses a task-specific coding route rather than sending every generated file to the same generic model:

1. Optional custom Qwen3-Coder endpoint, when `APP_MODEL_API_KEY` and `APP_MODEL_BASE_URL` are configured (explicitly configured by the operator).
2. Gemini, using `GEMINI_MODEL` or `gemini-3.8-flash`, for the default Auto route.
3. Qwen 3.8 27B through Groq, model ID `qwen/qwen3.8-27b`, as an explicitly selectable coding engine when `GROQ_API_KEY` is configured.
4. Groq general fallback, using `GROQ_MODEL` or `openai/gpt-oss-120b`.

The App Studio engine selector can force Auto, Qwen, Gemini, or Groq. Auto tries Gemini and then the general Groq fallback; it does not silently choose the metered Groq Qwen model. Choose Qwen explicitly when you want that coding model. A custom Qwen3-Coder endpoint is only used when an operator has configured its endpoint and key.

### Why these models

- **Qwen 3.8 27B** is a coding/agentic model listed by Groq with tool use and JSON modes. Its current Groq model ID is `qwen/qwen3.8-27b`. The model is marked Preview and has metered input/output pricing; availability and account quotas may vary.
- **Qwen3-Coder-Next** is an open-weight coding model designed for coding agents and long-context repository work. Its official project describes support for agentic coding platforms and 256K context. It is not a free hosted API by itself. Aether can call it through an OpenAI-compatible inference endpoint.
- **Gemini 3.8 Flash** is the configured Google fallback. The model ID is `gemini-3.8-flash`.

### Custom Qwen3-Coder endpoint

Configure the following Cloudflare Worker secrets/vars:

| Name | Meaning |
|---|---|
| `APP_MODEL_BASE_URL` | OpenAI-compatible API base URL; Aether appends `/chat/completions` |
| `APP_MODEL_API_KEY` | API key for that endpoint |
| `APP_MODEL_NAME` | Exact model ID required by the endpoint |
| `APP_GROQ_MODEL` | Optional Groq coding-model override |

The endpoint must accept OpenAI-compatible Chat Completions requests. For Qwen3-Coder-Next, use a serving stack/provider that supports the model's tokenizer and tool parser; the official Qwen repository documents vLLM and SGLang integration. Do not put keys in the browser or repository.

### Generation reliability

App Studio generates files separately to reduce response size and avoid a single huge JSON payload. It validates JSON project manifests and basic HTML entry points, reports truncated provider response envelopes, and keeps the model name used in the project result. The generation prompt explicitly prohibits replacing an unrelated requested application with a portfolio/profile site.

## 2. Agentic development systems

These GitHub projects are references for later agent-runtime integration, not model APIs that can be called directly from a Cloudflare Worker:

- [Dyad](https://github.com/dyad-sh/dyad): local open-source AI app builder; core repository code outside `src/pro` is Apache-2.0, while `src/pro` uses a separate fair-source license. Aether does not copy Dyad source code.
- [OpenHands](https://github.com/openhands/openhands): agent UI and tooling. The current architecture uses an Agent Server supplied by the OpenHands software-agent SDK. It requires a separate agent runtime/workspace host; it is not just an LLM endpoint.
- [Pi](https://github.com/badlogic/pi): a coding-agent runtime worth evaluating for a future tool-using build loop.

A future agent runtime should be a separate sandboxed service with repository workspaces, command execution limits, audit logs, and explicit user approval for deployments or destructive changes. Do not execute model-generated shell commands inside the Cloudflare request handler.

## 3. Video generation

### Backend options

- **Agnes**: managed hosted video API already supported by Aether. Configure `AGNES_API_KEY`.
- **WanGP**: remote GPU workflow exposed through WanGP's Streamable HTTP MCP endpoint. The endpoint normally ends in `/mcp`. Aether calls the documented `wangp_generate`, `wangp_session`, and Gallery download tools.

In the Video Studio, choose Agnes or WanGP. The WanGP route uses its configured `gen_video` template by default. Enter an exact installed `model_type` in the optional WanGP model field, or set `WANGP_VIDEO_MODEL_TYPE`, to pin a particular model instead of using the default template.

### WanGP model families

The current WanGP project lists video models including:

- Wan 2.1 / Wan 2.2
- LTX-2 / LTX-2.3 / LTX-2.5
- Hunyuan Video 1 / 1.5
- MiniMax H3 and additional video engines supported by the installed WanGP version

Model IDs, model defaults, and compatible settings can change by WanGP version. Use WanGP's own model browser and exported settings to choose a specific model ID; do not assume every model is installed or fits the available VRAM.

### WanGP setup

1. Install WanGP on a separate GPU host and install/download the desired model weights.
2. In WanGP, enable its MCP server in Configuration → Agents → Enable MCP with Web UI, then restart. Alternatively, run WanGP in MCP mode.
3. Use a trusted HTTPS reverse proxy/tunnel to make the MCP endpoint reachable by the Cloudflare Worker. Do not expose an unauthenticated MCP server to the public internet.
4. Configure `WANGP_MCP_URL` as the full HTTPS MCP URL ending in `/mcp`.
5. If the MCP server uses bearer-token authentication, configure `WANGP_MCP_TOKEN` as a Worker secret.
6. Optionally set `WANGP_VIDEO_MODEL_TYPE` to an exact model ID installed on that WanGP host. If omitted, Aether uses the WanGP `gen_video` template.
7. Deploy the Worker and select WanGP in Video Studio.

WanGP's MCP authentication is separate from its browser UI login. Follow the current WanGP authentication/HTTPS documentation for the selected deployment mode.

## 4. 3D assets and worlds

WanGP's current catalog also lists 3D asset models and workflows, including:

- **TRELLIS.2** — image-conditioned 3D asset generation and texture workflows.
- **Hunyuan3D 2.1** — shape and texture generation.
- Other models for 3D reconstruction, animation, and interactive worlds.

The standalone TRELLIS.2 repository documents a 24 GB minimum NVIDIA GPU for its own inference setup; the actual requirement depends on the chosen model and WanGP optimization profile. This is not a phone/Cloudflare workload. WanGP's documented `gen_3d` workflow starts from an image of the object; a text-only request may first need an image-generation step. These workflows are available within a configured WanGP installation. Aether's first WanGP connector currently exposes video generation; a dedicated 3D Studio and media-upload/asset-download workflow remains a follow-up integration.

## 5. Cost and device reality

- GitHub source code being free does not make model inference free.
- Groq Qwen 3.8 is metered; account-specific free quotas are not guaranteed.
- Open-weight Qwen, Wan, LTX, Hunyuan, TRELLIS, and Hunyuan3D models still require compute and storage to serve.
- Cloudflare Workers do not provide the GPU runtime needed for large video/3D diffusion models.
- Android is the client/control surface in this architecture, not the GPU inference host.
- For a no-budget setup, use provider free quotas only where currently available; otherwise WanGP requires an existing GPU host or a paid remote GPU.

## 6. Upstream references

- [Qwen3-Coder official repository](https://github.com/QwenLM/Qwen3-Coder)
- [Groq Qwen 3.8 model page](https://console.groq.com/docs/model/qwen/qwen3.8-27b)
- [Gemini model catalogue](https://ai.google.dev/gemini-api/docs/models)
- [Dyad](https://github.com/dyad-sh/dyad)
- [OpenHands](https://github.com/openhands/openhands)
- [WanGP](https://github.com/deepbeepmeep/WanGP)
- [WanGP API documentation](https://github.com/deepbeepmeep/WanGP/blob/main/docs/API.md)
- [Wan 2.2](https://github.com/Wan-Video/Wan2.2)
- [LTX-2](https://github.com/Lightricks/LTX-2)
- [Hunyuan Video](https://github.com/Tencent-Hunyuan/HunyuanVideo)
- [TRELLIS.2](https://github.com/microsoft/TRELLIS.2)
- [TRELLIS (original)](https://github.com/microsoft/TRELLIS)
- [Hunyuan3D-2](https://github.com/Tencent-Hunyuan/Hunyuan3D-2)


## Current integration update

### Additional app-generation models
- **Qwen3 Coder**: selectable directly through OpenRouter using `qwen/qwen3-coder`.
- **DeepSeek V3.2**: selectable directly through OpenRouter using `deepseek/deepseek-v3.2`.
- Add `OPENROUTER_API_KEY` as a Cloudflare Worker secret. Both model choices are available in the Chat model selector and App Studio engine selector.
- To avoid unexpected API spend, Auto excludes OpenRouter. Auto retains the existing custom-Qwen/Gemini/Groq route. Choose Qwen3 Coder or DeepSeek explicitly when you want to use those models.
- App Studio still writes separate files to reduce oversized responses; it retries failed files after checking JSON manifests, HTML entrypoints, React mount code and obvious truncation markers. Its prompt explicitly prohibits replacing the requested product with an unrelated portfolio/profile.

### Live WanGP video model discovery
- When `WANGP_MCP_URL` is configured, `GET /api/video/models` calls the WanGP MCP `wangp_models` tool with `filters.main_output="video"`.
- Video Studio displays the installed model types returned by the connected WanGP host. Selecting a model sends its exact `model_type` to `wangp_generate(settings={...})`; leaving it on Auto uses the host's `gen_video` template or the configured `WANGP_VIDEO_MODEL_TYPE`.
- The UI marks likely 3D/world video models when the model metadata outputs, name or description identify 3D/world/scene capability. This is based on the live model catalogue, not a hard-coded list.
- The connected WanGP installation may expose Wan 2.1/2.2, LTX-2/2.3/2.5, Hunyuan Video, MiniMax H3 and additional model variants. Only installed and compatible model types are selectable.
- WanGP's 3D asset models (for example TRELLIS.2 and Hunyuan3D 2.1) are distinct from video models. Aether's current dynamic selector filters video outputs; a dedicated 3D asset workflow still needs image upload, `gen_3d` task support, and mesh/GLB download handling.

The OpenRouter choices are metered unless the provider explicitly offers a free route for that model. WanGP's model weights may be open, but generation still consumes the compute of the separate GPU host. Android remains the control surface, not the model runtime.
