import { Component, For, Show, createMemo } from "solid-js"
import { Tag } from "@opencode-ai/ui/tag"
import { useParams } from "@solidjs/router"
import { useLanguage } from "@/context/language"
import { useGlobalSync } from "@/context/global-sync"
import { decode64 } from "@/utils/base64"

export const SettingsCommands: Component = () => {
  const language = useLanguage()
  const globalSync = useGlobalSync()
  const params = useParams()
  const directory = createMemo(() => decode64(params.dir) ?? "")
  const list = createMemo(() => {
    const path = directory()
    if (!path) return globalSync.data.command ?? []
    const child = globalSync.child(path)
    return child[0].command ?? []
  })

  return (
    <div class="flex flex-col h-full overflow-y-auto">
      <div class="flex flex-col gap-6 p-6 max-w-[600px]">
        <h2 class="text-16-medium text-text-strong">{language.t("settings.commands.title")}</h2>
        <p class="text-14-regular text-text-weak">{language.t("settings.commands.description")}</p>
        <Show
          when={list().length > 0}
          fallback={<div class="text-14-regular text-text-weak">{language.t("palette.empty")}</div>}
        >
          <div class="bg-surface-raised-base px-4 rounded-lg">
            <For each={list()}>
              {(cmd) => (
                <div class="flex flex-col gap-2 py-4 border-b border-border-weak-base last:border-none">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-14-medium text-text-strong">{cmd.name}</span>
                    <Show when={cmd.source}>
                      {(value) => <Tag>{value()}</Tag>}
                    </Show>
                    <Show when={cmd.agent}>
                      {(value) => <Tag>@{value()}</Tag>}
                    </Show>
                    <Show when={cmd.model}>
                      {(value) => <Tag>{value()}</Tag>}
                    </Show>
                  </div>
                  <Show when={cmd.description}>
                    {(value) => <span class="text-14-regular text-text-weak">{value()}</span>}
                  </Show>
                  <div class="text-12-regular text-text-weak font-mono">/{cmd.name}</div>
                  <Show when={cmd.template}>
                    {(value) => (
                      <pre class="text-12-regular text-text-weak bg-surface-base rounded-md p-3 whitespace-pre-wrap max-h-40 overflow-auto">
                        {value()}
                      </pre>
                    )}
                  </Show>
                </div>
              )}
            </For>
          </div>
        </Show>
      </div>
    </div>
  )
}
