import type { Project, ProviderListResponse } from "@opencode-ai/sdk/v2/client"

export const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

export function normalizeProviderList(input: ProviderListResponse): ProviderListResponse {
  const unieai = {
    id: "unieai",
    name: "UnieAI",
    env: ["UNIEAI_API_KEY"],
    api: "https://api.unieai.com/v1",
    npm: "@ai-sdk/openai-compatible",
    models: {
      "unieai-coder": {
        id: "unieai-coder",
        name: "UnieAI-Coder",
        release_date: "2024-02-07",
        attachment: true,
        reasoning: true,
        temperature: true,
        tool_call: true,
        limit: {
          context: 128000,
          output: 8192,
        },
        options: {},
      },
    },
  }
  const hasUnieai = input.all.some((provider) => provider.id === "unieai")
  const all = hasUnieai ? input.all : [...input.all, unieai]
  const defaults = hasUnieai ? input.default : { ...input.default, unieai: "unieai-coder" }
  const active = (info: ProviderListResponse["all"][number]["models"][string]) =>
    !("status" in info) || info.status !== "deprecated"

  return {
    ...input,
    all: all.map((provider) => ({
      ...provider,
      models: Object.fromEntries(Object.entries(provider.models).filter(([, info]) => active(info))),
    })),
    default: defaults,
  }
}

export function sanitizeProject(project: Project) {
  if (!project.icon?.url && !project.icon?.override) return project
  return {
    ...project,
    icon: {
      ...project.icon,
      url: undefined,
      override: undefined,
    },
  }
}
