import type { ProviderAuthAuthorization } from "@opencode-ai/sdk/v2/client"
import { Button } from "@opencode-ai/ui/button"
import { useDialog } from "@opencode-ai/ui/context/dialog"
import { Dialog } from "@opencode-ai/ui/dialog"
import { Icon } from "@opencode-ai/ui/icon"
import { IconButton } from "@opencode-ai/ui/icon-button"
import type { IconName } from "@opencode-ai/ui/icons/provider"
import { List, type ListRef } from "@opencode-ai/ui/list"
import { ProviderIcon } from "@opencode-ai/ui/provider-icon"
import { Spinner } from "@opencode-ai/ui/spinner"
import { TextField } from "@opencode-ai/ui/text-field"
import { showToast } from "@opencode-ai/ui/toast"
import { iife } from "@opencode-ai/util/iife"
import { useParams } from "@solidjs/router"
import { createMemo, For, Match, onCleanup, onMount, Show, Switch } from "solid-js"
import { createStore, produce } from "solid-js/store"
import { Link } from "@/components/link"
import { useLanguage } from "@/context/language"
import { useGlobalSDK } from "@/context/global-sdk"
import { useGlobalSync } from "@/context/global-sync"
import { normalizeProviderList } from "@/context/global-sync/utils"
import { usePlatform } from "@/context/platform"
import { decode64 } from "@/utils/base64"
import { DialogSelectModel } from "./dialog-select-model"
import { DialogSelectProvider } from "./dialog-select-provider"

export function DialogConnectProvider(props: { provider: string }) {
  const dialog = useDialog()
  const globalSync = useGlobalSync()
  const globalSDK = useGlobalSDK()
  const platform = usePlatform()
  const language = useLanguage()
  const params = useParams()
  const directory = createMemo(() => decode64(params.dir) ?? "")

  const alive = { value: true }
  const timer = { current: undefined as ReturnType<typeof setTimeout> | undefined }

  onCleanup(() => {
    alive.value = false
    if (timer.current === undefined) return
    clearTimeout(timer.current)
    timer.current = undefined
  })

  const provider = createMemo(() => globalSync.data.provider.all.find((x) => x.id === props.provider)!)
  const methods = createMemo(
    () =>
      globalSync.data.provider_auth[props.provider] ?? [
        {
          type: "api",
          label: language.t("provider.connect.method.apiKey"),
        },
      ],
  )
  const [store, setStore] = createStore({
    methodIndex: undefined as undefined | number,
    authorization: undefined as undefined | ProviderAuthAuthorization,
    state: "pending" as undefined | "pending" | "complete" | "error",
    error: undefined as string | undefined,
  })

  const method = createMemo(() => (store.methodIndex !== undefined ? methods().at(store.methodIndex!) : undefined))

  const refreshProviders = async () => {
    const list = await globalSDK.client.provider.list().then((x) => x.data).catch(() => undefined)
    if (list) globalSync.set("provider", normalizeProviderList(list))
    const path = directory()
    if (!path) return
    const scoped = await globalSDK.client.provider.list({ directory: path }).then((x) => x.data).catch(() => undefined)
    if (!scoped) return
    const [, setStore] = globalSync.child(path)
    setStore("provider", normalizeProviderList(scoped))
  }

  const methodLabel = (value?: { type?: string; label?: string }) => {
    if (!value) return ""
    if (value.type === "api") return language.t("provider.connect.method.apiKey")
    return value.label ?? ""
  }

  async function selectMethod(index: number) {
    if (timer.current !== undefined) {
      clearTimeout(timer.current)
      timer.current = undefined
    }

    const method = methods()[index]
    setStore(
      produce((draft) => {
        draft.methodIndex = index
        draft.authorization = undefined
        draft.state = undefined
        draft.error = undefined
      }),
    )

    if (method.type === "oauth") {
      setStore("state", "pending")
      const start = Date.now()
      await globalSDK.client.provider.oauth
        .authorize(
          {
            providerID: props.provider,
            method: index,
          },
          { throwOnError: true },
        )
        .then((x) => {
          if (!alive.value) return
          const elapsed = Date.now() - start
          const delay = 1000 - elapsed

          if (delay > 0) {
            if (timer.current !== undefined) clearTimeout(timer.current)
            timer.current = setTimeout(() => {
              timer.current = undefined
              if (!alive.value) return
              setStore("state", "complete")
              setStore("authorization", x.data!)
            }, delay)
            return
          }
          setStore("state", "complete")
          setStore("authorization", x.data!)
        })
        .catch((e) => {
          if (!alive.value) return
          setStore("state", "error")
          setStore("error", String(e))
        })
    }
  }

  let listRef: ListRef | undefined
  function handleKey(e: KeyboardEvent) {
    if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
      return
    }
    if (e.key === "Escape") return
    listRef?.onKeyDown(e)
  }

  onMount(() => {
    if (methods().length === 1) {
      selectMethod(0)
    }
    document.addEventListener("keydown", handleKey)
    onCleanup(() => {
      document.removeEventListener("keydown", handleKey)
    })
  })

  async function complete() {
    const path = directory()
    if (path) {
      await globalSDK.client.instance.dispose({ directory: path }).catch(() => undefined)
    }
    await globalSDK.client.global.dispose()
    dialog.close()
    showToast({
      variant: "success",
      icon: "circle-check",
      title: language.t("provider.connect.toast.connected.title", { provider: provider().name }),
      description: language.t("provider.connect.toast.connected.description", { provider: provider().name }),
    })
  }

  function goBack() {
    if (methods().length === 1) {
      dialog.show(() => <DialogSelectProvider />)
      return
    }
    if (store.authorization) {
      setStore("authorization", undefined)
      setStore("methodIndex", undefined)
      return
    }
    if (store.methodIndex) {
      setStore("methodIndex", undefined)
      return
    }
    dialog.show(() => <DialogSelectProvider />)
  }

  return (
    <Dialog
      title={
        <IconButton
          tabIndex={-1}
          icon="arrow-left"
          variant="ghost"
          onClick={goBack}
          aria-label={language.t("common.goBack")}
        />
      }
    >
      <div class="flex flex-col gap-6 px-2.5 pb-3">
        <div class="px-2.5 flex gap-4 items-center">
          <ProviderIcon id={props.provider as IconName} class="size-5 shrink-0 icon-strong-base" />
          <div class="text-16-medium text-text-strong">
            <Switch>
              <Match when={props.provider === "anthropic" && method()?.label?.toLowerCase().includes("max")}>
                {language.t("provider.connect.title.anthropicProMax")}
              </Match>
              <Match when={true}>{language.t("provider.connect.title", { provider: provider().name })}</Match>
            </Switch>
          </div>
        </div>
        <div class="px-2.5 pb-10 flex flex-col gap-6">
          <Switch>
            <Match when={store.methodIndex === undefined}>
              <div class="text-14-regular text-text-base">
                {language.t("provider.connect.selectMethod", { provider: provider().name })}
              </div>
              <div class="">
                <List
                  ref={(ref) => {
                    listRef = ref
                  }}
                  items={methods}
                  key={(m) => m?.label}
                  onSelect={async (method, index) => {
                    if (!method) return
                    selectMethod(index)
                  }}
                >
                  {(i) => (
                    <div class="w-full flex items-center gap-x-2">
                      <div class="w-4 h-2 rounded-[1px] bg-input-base shadow-xs-border-base flex items-center justify-center">
                        <div class="w-2.5 h-0.5 ml-0 bg-icon-strong-base hidden" data-slot="list-item-extra-icon" />
                      </div>
                      <span>{methodLabel(i)}</span>
                    </div>
                  )}
                </List>
              </div>
            </Match>
            <Match when={store.state === "pending"}>
              <div class="text-14-regular text-text-base">
                <div class="flex items-center gap-x-2">
                  <Spinner />
                  <span>{language.t("provider.connect.status.inProgress")}</span>
                </div>
              </div>
            </Match>
            <Match when={store.state === "error"}>
              <div class="text-14-regular text-text-base">
                <div class="flex items-center gap-x-2">
                  <Icon name="circle-ban-sign" class="text-icon-critical-base" />
                  <span>{language.t("provider.connect.status.failed", { error: store.error ?? "" })}</span>
                </div>
              </div>
            </Match>
            <Match when={method()?.type === "api"}>
              {iife(() => {
                    const [formStore, setFormStore] = createStore({
                      key: "",
                      error: undefined as string | undefined,
                      models: [{ id: "", name: "" }],
                      fetched: [] as { id: string; name?: string }[],
                      loading: false,
                    })

                    const addModel = () => {
                      setFormStore(
                        "models",
                    produce((draft) => {
                      draft.push({ id: "", name: "" })
                    }),
                  )
                }

                    const removeModel = (index: number) => {
                      if (formStore.models.length <= 1) return
                      setFormStore(
                        "models",
                    produce((draft) => {
                      draft.splice(index, 1)
                    }),
                      )
                    }

                    const pick = (item: { id: string; name?: string }) => {
                      const id = item.id.trim()
                      if (!id) return
                      const exists = formStore.models.some((model) => model.id.trim() === id)
                      if (exists) return
                      setFormStore(
                        "models",
                        produce((draft) => {
                          draft.push({ id, name: item.name ?? "" })
                        }),
                      )
                    }

                    const load = async () => {
                      const key = formStore.key.trim()
                      if (!key) {
                        setFormStore("error", language.t("provider.connect.apiKey.required"))
                        return
                      }
                      if (formStore.loading) return
                      setFormStore("loading", true)

                      const api = "https://api.unieai.com/v1"
                      const done = () => setFormStore("loading", false)
                      const call = async (path: string) => {
                        const res = await fetch(`${api}${path}`, {
                          headers: {
                            Authorization: `Bearer ${key}`,
                          },
                        }).catch(() => undefined)
                        if (!res) return { ok: false, data: undefined, status: 0 }
                        const data = await res.json().catch(() => undefined)
                        return { ok: res.ok, data, status: res.status }
                      }

                      const results = await Promise.all([call("/models"), call("/model")])
                      const hit = results.find((item) => item.ok && item.data)
                      const data = hit?.data
                      const items = (Array.isArray(data?.data)
                        ? data.data
                        : Array.isArray(data?.models)
                          ? data.models
                          : []) as Array<{ id?: unknown; name?: unknown }>
                      const list = items
                        .map((item) => {
                          const id = typeof item?.id === "string" ? item.id : ""
                          const name = typeof item?.name === "string" ? item.name : ""
                          return { id, name }
                        })
                        .filter((item) => !!item.id)

                      if (!list.length) {
                        done()
                        const hint = hit?.status ? `HTTP ${hit.status}` : language.t("dialog.model.empty")
                        showToast({ title: language.t("common.requestFailed"), description: hint })
                        return
                      }

                      setFormStore("fetched", list)
                      done()
                    }

                    async function handleSubmit(e: SubmitEvent) {
                      e.preventDefault()

                      const form = e.currentTarget as HTMLFormElement
                  const formData = new FormData(form)
                  const apiKey = formData.get("apiKey") as string

                  if (!apiKey?.trim()) {
                    setFormStore("error", language.t("provider.connect.apiKey.required"))
                    return
                  }

                  setFormStore("error", undefined)
                  if (provider().id !== "unieai") {
                    await globalSDK.client.auth.set({
                      providerID: props.provider,
                      auth: {
                        type: "api",
                        key: apiKey,
                      },
                    })
                  }
                  if (provider().id === "unieai") {
                    const models = formStore.models
                      .map((item) => ({
                        id: item.id.trim(),
                        name: item.name.trim(),
                      }))
                      .filter((item) => !!item.id)
                    const ids = new Set<string>()
                    const list = Object.fromEntries(
                      models
                        .filter((item) => {
                          if (ids.has(item.id)) return false
                          ids.add(item.id)
                          return true
                        })
                        .map((item) => [
                          item.id,
                          {
                            name: item.name || item.id,
                            options: {
                              apiKey,
                            },
                          },
                        ]),
                    )
                    const blacklist = globalSync.data.config.provider?.unieai?.blacklist ?? []
                    const nextBlacklist = blacklist.filter((id) => !ids.has(id))
                    const disabled = globalSync.data.config.disabled_providers ?? []
                    const nextDisabled = disabled.filter((id) => id !== "unieai")
                    await globalSync.updateConfig({
                    ...(Object.keys(list).length
                      ? { provider: { unieai: { models: list, blacklist: nextBlacklist } } }
                      : {}),
                    disabled_providers: nextDisabled,
                  })
                  await refreshProviders()
                }
                  await complete()
                }

                return (
                  <div class="flex flex-col gap-6">
                    <Switch>
                      <Match when={provider().id === "unieai"}>
                        <div class="flex flex-col gap-4">
                          <div class="text-14-regular text-text-base">
                            {language.t("provider.connect.unieaiStudio.visit.prefix")}
                            <Link href="https://studio.unieai.com" tabIndex={-1}>
                              {language.t("provider.connect.unieaiStudio.visit.link")}
                            </Link>
                            {language.t("provider.connect.unieaiStudio.visit.suffix")}
                          </div>
                        </div>
                      </Match>
                      <Match when={provider().id === "opencode"}>
                        <div class="flex flex-col gap-4">
                          <div class="text-14-regular text-text-base">
                            {language.t("provider.connect.opencodeZen.line1", { brand: "UnieAI Agent" })}
                          </div>
                          <div class="text-14-regular text-text-base">
                            {language.t("provider.connect.opencodeZen.line2")}
                          </div>
                          <div class="text-14-regular text-text-base">
                            {language.t("provider.connect.opencodeZen.visit.prefix")}
                            <Link href="https://opencode.ai/zen" tabIndex={-1}>
                              opencode.ai/zen
                            </Link>
                            {language.t("provider.connect.opencodeZen.visit.suffix")}
                          </div>
                        </div>
                      </Match>
                      <Match when={true}>
                        <div class="text-14-regular text-text-base">
                          {language.t("provider.connect.apiKey.description", { provider: provider().name })}
                        </div>
                      </Match>
                    </Switch>
                    <form onSubmit={handleSubmit} class="flex flex-col items-start gap-4">
                      <TextField
                        autofocus
                        type="text"
                        label={language.t("provider.connect.apiKey.label", { provider: provider().name })}
                        placeholder={language.t("provider.connect.apiKey.placeholder")}
                        name="apiKey"
                        value={formStore.key}
                        onChange={setFormStore.bind(null, "key")}
                        validationState={formStore.error ? "invalid" : undefined}
                        error={formStore.error}
                      />
                      <Show when={provider().id === "unieai"}>
                        <div class="w-full flex flex-col gap-3">
                          <div class="flex items-center justify-between gap-2">
                            <label class="text-12-medium text-text-weak">
                              {language.t("provider.custom.models.label")}
                            </label>
                            <Button
                              type="button"
                              size="small"
                              variant="ghost"
                              disabled={!formStore.key.trim() || formStore.loading}
                              onClick={load}
                            >
                              {formStore.loading
                                ? language.t("common.loading")
                                : language.t("provider.connect.unieaiModels.fetch")}
                            </Button>
                          </div>
                          <Show when={formStore.fetched.length > 0}>
                            <div class="flex flex-col gap-2">
                              <div class="text-12-medium text-text-weak">
                                {language.t("provider.connect.unieaiModels.available")}
                              </div>
                              <List
                                search={{ placeholder: language.t("common.search.placeholder") }}
                                activeIcon="plus-small"
                                key={(item) => item.id}
                                items={() => formStore.fetched}
                                filterKeys={["id", "name"]}
                                onSelect={(item) => {
                                  if (!item) return
                                  pick(item)
                                }}
                              >
                                {(item) => (
                                  <div class="px-1.25 w-full flex items-center gap-x-3">
                                    <span>{item.id}</span>
                                    <Show when={item.name}>
                                      <span class="text-14-regular text-text-weak">{item.name}</span>
                                    </Show>
                                  </div>
                                )}
                              </List>
                            </div>
                          </Show>
                          <For each={formStore.models}>
                            {(model, index) => (
                              <div class="flex items-end gap-3">
                                <TextField
                                  label={language.t("provider.custom.models.id.label")}
                                  placeholder={language.t("provider.custom.models.id.placeholder")}
                                  value={model.id}
                                  onChange={(value) => setFormStore("models", index(), "id", value)}
                                />
                                <TextField
                                  label={language.t("provider.custom.models.name.label")}
                                  placeholder={language.t("provider.custom.models.name.placeholder")}
                                  value={model.name}
                                  onChange={(value) => setFormStore("models", index(), "name", value)}
                                />
                                <IconButton
                                  type="button"
                                  icon="trash"
                                  variant="ghost"
                                  disabled={formStore.models.length <= 1}
                                  aria-label={language.t("provider.custom.models.remove")}
                                  onClick={() => removeModel(index())}
                                />
                              </div>
                            )}
                          </For>
                          <Button type="button" variant="ghost" size="small" onClick={addModel}>
                            {language.t("provider.custom.models.add")}
                          </Button>
                        </div>
                      </Show>
                      <Button class="w-auto" type="submit" size="large" variant="primary">
                        {language.t("common.submit")}
                      </Button>
                    </form>
                  </div>
                )
              })}
            </Match>
            <Match when={method()?.type === "oauth"}>
              <Switch>
                <Match when={store.authorization?.method === "code"}>
                  {iife(() => {
                    const [formStore, setFormStore] = createStore({
                      value: "",
                      error: undefined as string | undefined,
                    })

                    onMount(() => {
                      if (store.authorization?.method === "code" && store.authorization?.url) {
                        platform.openLink(store.authorization.url)
                      }
                    })

                    async function handleSubmit(e: SubmitEvent) {
                      e.preventDefault()

                      const form = e.currentTarget as HTMLFormElement
                      const formData = new FormData(form)
                      const code = formData.get("code") as string

                      if (!code?.trim()) {
                        setFormStore("error", language.t("provider.connect.oauth.code.required"))
                        return
                      }

                      setFormStore("error", undefined)
                      const result = await globalSDK.client.provider.oauth
                        .callback({
                          providerID: props.provider,
                          method: store.methodIndex,
                          code,
                        })
                        .then((value) =>
                          value.error ? { ok: false as const, error: value.error } : { ok: true as const },
                        )
                        .catch((error) => ({ ok: false as const, error }))
                      if (result.ok) {
                        await complete()
                        return
                      }
                      const message = result.error instanceof Error ? result.error.message : String(result.error)
                      setFormStore("error", message || language.t("provider.connect.oauth.code.invalid"))
                    }

                    return (
                      <div class="flex flex-col gap-6">
                        <div class="text-14-regular text-text-base">
                          {language.t("provider.connect.oauth.code.visit.prefix")}
                          <Link href={store.authorization!.url}>
                            {language.t("provider.connect.oauth.code.visit.link")}
                          </Link>
                          {language.t("provider.connect.oauth.code.visit.suffix", { provider: provider().name })}
                        </div>
                        <form onSubmit={handleSubmit} class="flex flex-col items-start gap-4">
                          <TextField
                            autofocus
                            type="text"
                            label={language.t("provider.connect.oauth.code.label", { method: method()?.label ?? "" })}
                            placeholder={language.t("provider.connect.oauth.code.placeholder")}
                            name="code"
                            value={formStore.value}
                            onChange={setFormStore.bind(null, "value")}
                            validationState={formStore.error ? "invalid" : undefined}
                            error={formStore.error}
                          />
                          <Button class="w-auto" type="submit" size="large" variant="primary">
                            {language.t("common.submit")}
                          </Button>
                        </form>
                      </div>
                    )
                  })}
                </Match>
                <Match when={store.authorization?.method === "auto"}>
                  {iife(() => {
                    const code = createMemo(() => {
                      const instructions = store.authorization?.instructions
                      if (instructions?.includes(":")) {
                        return instructions?.split(":")[1]?.trim()
                      }
                      return instructions
                    })

                    onMount(() => {
                      void (async () => {
                        if (store.authorization?.url) {
                          platform.openLink(store.authorization.url)
                        }

                        const result = await globalSDK.client.provider.oauth
                          .callback({
                            providerID: props.provider,
                            method: store.methodIndex,
                          })
                          .then((value) =>
                            value.error ? { ok: false as const, error: value.error } : { ok: true as const },
                          )
                          .catch((error) => ({ ok: false as const, error }))

                        if (!alive.value) return

                        if (!result.ok) {
                          const message = result.error instanceof Error ? result.error.message : String(result.error)
                          setStore("state", "error")
                          setStore("error", message)
                          return
                        }

                        await complete()
                      })()
                    })

                    return (
                      <div class="flex flex-col gap-6">
                        <div class="text-14-regular text-text-base">
                          {language.t("provider.connect.oauth.auto.visit.prefix")}
                          <Link href={store.authorization!.url}>
                            {language.t("provider.connect.oauth.auto.visit.link")}
                          </Link>
                          {language.t("provider.connect.oauth.auto.visit.suffix", { provider: provider().name })}
                        </div>
                        <TextField
                          label={language.t("provider.connect.oauth.auto.confirmationCode")}
                          class="font-mono"
                          value={code()}
                          readOnly
                          copyable
                        />
                        <div class="text-14-regular text-text-base flex items-center gap-4">
                          <Spinner />
                          <span>{language.t("provider.connect.status.waiting")}</span>
                        </div>
                      </div>
                    )
                  })}
                </Match>
              </Switch>
            </Match>
          </Switch>
        </div>
      </div>
    </Dialog>
  )
}
