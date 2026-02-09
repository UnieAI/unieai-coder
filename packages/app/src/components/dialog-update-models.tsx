import { Button } from "@opencode-ai/ui/button"
import { Dialog } from "@opencode-ai/ui/dialog"
import { IconButton } from "@opencode-ai/ui/icon-button"
import { ProviderIcon } from "@opencode-ai/ui/provider-icon"
import { TextField } from "@opencode-ai/ui/text-field"
import { showToast } from "@opencode-ai/ui/toast"
import { iconNames, type IconName } from "@opencode-ai/ui/icons/provider"
import { useParams } from "@solidjs/router"
import { createMemo, type Component, For, Show } from "solid-js"
import { createStore } from "solid-js/store"
import { useGlobalSDK } from "@/context/global-sdk"
import { useGlobalSync } from "@/context/global-sync"
import { normalizeProviderList } from "@/context/global-sync/utils"
import { useLanguage } from "@/context/language"
import { useProviders } from "@/hooks/use-providers"
import { decode64 } from "@/utils/base64"

type ProviderItem = ReturnType<ReturnType<typeof useProviders>["all"]>[number]
type ModelItem = ProviderItem["models"][string]

type Props = {
  providerID: string
  modelID?: string
}

export const DialogUpdateModels: Component<Props> = (props) => {
  const language = useLanguage()
  const globalSDK = useGlobalSDK()
  const globalSync = useGlobalSync()
  const providers = useProviders()
  const params = useParams()
  const directory = createMemo(() => decode64(params.dir) ?? "")

  const icon = (id: string): IconName => {
    if (iconNames.includes(id as IconName)) return id as IconName
    return "synthetic"
  }

  const provider = createMemo(() => providers.all().find((item) => item.id === props.providerID))
  const list = createMemo(() => {
    const current = provider()
    if (!current) return []
    const items = Object.values(current.models).slice()
    const filtered = props.modelID ? items.filter((item) => item.id === props.modelID) : items
    return filtered.sort((a, b) => a.name.localeCompare(b.name))
  })

  const [edit, setEdit] = createStore<Record<string, { name?: string; key?: string } | undefined>>({})

  const base = (item: ModelItem) => {
    const config = globalSync.data.config.provider?.[props.providerID]?.models?.[item.id]
    const name = config?.name ?? item.name
    const modelKey = item.options?.apiKey
    const configKey = config?.options?.apiKey
    const key = typeof configKey === "string" ? configKey : typeof modelKey === "string" ? modelKey : ""
    return { name, key }
  }

  const refresh = async () => {
    const list = await globalSDK.client.provider.list().then((x) => x.data).catch(() => undefined)
    if (list) globalSync.set("provider", normalizeProviderList(list))
    const path = directory()
    if (!path) return
    const scoped = await globalSDK.client.provider.list({ directory: path }).then((x) => x.data).catch(() => undefined)
    if (!scoped) return
    const child = globalSync.child(path)
    child[1]("provider", normalizeProviderList(scoped))
  }

  const save = async (item: ModelItem) => {
    const editKey = item.id
    const current = edit[editKey]
    if (!current) return

    const fallback = base(item)
    const nextName = current.name === undefined ? fallback.name : current.name.trim()
    const nextKey = current.key === undefined ? fallback.key : current.key.trim()

    const nameChanged = current.name !== undefined && !!nextName && nextName !== fallback.name
    const keyChanged = current.key !== undefined && nextKey !== fallback.key

    if (!nameChanged && !keyChanged) {
      setEdit(editKey, undefined)
      return
    }

    const update = {
      ...(nameChanged ? { name: nextName } : {}),
      ...(keyChanged ? { options: { apiKey: nextKey } } : {}),
    }

    await globalSync
      .updateConfig({
        provider: {
          [props.providerID]: {
            models: {
              [item.id]: update,
            },
          },
        },
      })
      .then(() => {
        const existing = globalSync.data.config.provider?.[props.providerID]?.models?.[item.id] ?? {}
        const existingOptions = existing.options ?? {}
        const next = {
          ...existing,
          ...(nameChanged ? { name: nextName } : {}),
          ...(keyChanged ? { options: { ...existingOptions, apiKey: nextKey } } : {}),
        }
        globalSync.set("config", "provider", props.providerID, "models", item.id, next)
        setEdit(editKey, undefined)
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err)
        showToast({ title: language.t("common.requestFailed"), description: message })
      })
  }

  const removeModel = async (item: ModelItem) => {
    const config = globalSync.data.config.provider?.[props.providerID]
    const blacklist = config?.blacklist ?? []
    if (blacklist.includes(item.id)) return
    const next = [...blacklist, item.id]
    await globalSync
      .updateConfig({
        provider: {
          [props.providerID]: {
            blacklist: next,
          },
        },
      })
      .then(() => refresh())
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err)
        showToast({ title: language.t("common.requestFailed"), description: message })
      })
  }

  const confirmDelete = (item: ModelItem) => {
    showToast({
      title: language.t("common.delete"),
      description: language.t("settings.models.delete.confirm", { name: item.name }),
      persistent: true,
      actions: [
        { label: language.t("common.cancel"), onClick: "dismiss" },
        { label: language.t("common.delete"), onClick: () => void removeModel(item) },
      ],
    })
  }

  return (
    <Dialog title={language.t("settings.providers.update")} transition>
      <div class="flex flex-col gap-6 px-2.5 pb-3 overflow-y-auto max-h-[60vh]">
        <div class="px-2.5 flex gap-4 items-center">
          <ProviderIcon id={icon(props.providerID)} class="size-5 shrink-0 icon-strong-base" />
          <div class="text-16-medium text-text-strong">{provider()?.name ?? props.providerID}</div>
        </div>

        <Show
          when={list().length > 0}
          fallback={<div class="px-2.5 text-14-regular text-text-weak">{language.t("dialog.model.empty")}</div>}
        >
          <div class="flex flex-col gap-4">
            <For each={list()}>
              {(item) => {
                const editKey = item.id
                const nameValue = () => edit[editKey]?.name ?? base(item).name
                const keyValue = () => edit[editKey]?.key ?? base(item).key
                return (
                  <div class="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-border-weak-base bg-surface-raised-base px-4 py-4">
                    <div class="min-w-0 flex-1">
                      <div class="text-14-regular text-text-strong">{item.id}</div>
                      <div class="mt-3 grid gap-3 max-w-[420px]">
                        <TextField
                          type="text"
                          label={language.t("provider.custom.field.name.label")}
                          placeholder={language.t("provider.custom.models.name.placeholder")}
                          value={nameValue()}
                          onChange={(next) => setEdit(editKey, "name", next)}
                          onBlur={() => void save(item)}
                          onKeyDown={(event: KeyboardEvent) => {
                            if (event.key !== "Enter" || event.isComposing) return
                            event.preventDefault()
                            void save(item)
                          }}
                        />
                        <TextField
                          type="text"
                          label={language.t("provider.connect.method.apiKey")}
                          placeholder={language.t("provider.connect.apiKey.placeholder")}
                          value={keyValue()}
                          onChange={(next) => setEdit(editKey, "key", next)}
                          onBlur={() => void save(item)}
                          onKeyDown={(event: KeyboardEvent) => {
                            if (event.key !== "Enter" || event.isComposing) return
                            event.preventDefault()
                            void save(item)
                          }}
                          class="font-mono"
                        />
                      </div>
                    </div>
                    <div class="flex items-center gap-2 flex-shrink-0">
                      <Button size="small" variant="ghost" onClick={() => void refresh()}>
                        {language.t("provider.connect.unieaiModels.fetch")}
                      </Button>
                      <IconButton
                        icon="trash"
                        variant="ghost"
                        aria-label={language.t("common.delete")}
                        onClick={(event) => {
                          event.stopPropagation()
                          confirmDelete(item)
                        }}
                      />
                    </div>
                  </div>
                )
              }}
            </For>
          </div>
        </Show>
      </div>
    </Dialog>
  )
}
