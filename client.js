window.__ModuleLoader__.load({
  id: '@local/dsh-default-chat',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const entry = 'default-chat-directory'
    const ns = 'local.default-chat'
    // Style the native group in place so its session actions and collapse state stay intact.
    function defaultChatGroupCss(workspaceId, label, projectsLabel) {
      if (!workspaceId || !label) return ''

      const area = '[data-sidebar-list-area]'
      const row = `[role="treeitem"][aria-expanded][data-row-key="${CSS.escape(`workspace:${workspaceId}`)}"]`
      const header = `${area} [role="tree"] ${row}`
      const title = `${header} > span:nth-child(3):has(> span:only-child)`

      // A section contains the native header followed by its sessions. In tree
      // mode the same sections are siblings within a role=group. A folded parent
      // owns its children's visibility; their rows may not exist in the DOM.
      const hasSection = (headerSelector) => `:has(> div > ${headerSelector}, > div > :not([role="group"]) > ${headerSelector})`
      const siblings = `${area} :is([role="tree"], [role="group"])${hasSection(row)}`
      const chat = `div:has(> ${row}, > :not([role="group"]) > ${row})`
      const otherWorkspace = `[role="treeitem"][aria-expanded][data-row-key^="workspace:"]:not([data-row-key="workspace:"]):not(${row})`
      const projects = `${siblings}[role="tree"]${hasSection(otherWorkspace)}`

      return `
        ${siblings} {
          display: flex;
          flex-direction: column;
          reading-flow: flex-visual;
          row-gap: 4px;
        }
        ${siblings} > div {
          flex: none;
          margin-block-start: 0;
        }
        ${siblings} > ${chat} { order: -2; }
        ${projects}::before {
          content: ${projectsLabel ? `"${CSS.escape(projectsLabel)}"` : 'none'};
          order: -1;
          padding: 8px var(--dsh-sidebar-row-padding) 0;
          color: var(--dsw-alias-label-tertiary);
          font-size: 12px;
          line-height: 18px;
        }
        ${header} > span:nth-child(1) { display: none; }
        ${header} > span:nth-child(2) { display: inline-flex; }
        ${title} > span { display: none; }
        ${title}::before {
          content: "${CSS.escape(label)}";
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: 14px;
          line-height: 20px;
        }
      `
    }

    /**
     * Route plain New Session requests to the configured Workspace (DSH 0.2.2-rc.5).
     * getDefaultWorkspaceId(signal) returns a Workspace ID or a promise for one.
     * onFailure('forbidden' | 'unavailable', error?) displays a localized notice.
     * Returns a Cordis disposer. Requires uiWorkspace, layout, and remoteAccess.
     */
    function installDefaultChatStart(ctx, getDefaultWorkspaceId, onFailure) {
      const navigation = ctx.uiWorkspace
      return ctx.effect(function* () {
        const lifetime = new AbortController()
        let globalCreateAllowed = false
        yield ctx.remoteAccess.whenAccess('session/create', () => {
          globalCreateAllowed = true
          return () => { globalCreateAllowed = false }
        })

        // The sidebar captures a traced service and the shortcut captures the raw
        // instance. Both read this method at click time. Scope the override to
        // that instance and compare descriptors, since Cordis wraps method reads.
        const own = Object.getOwnPropertyDescriptor(navigation, 'startSession')
        const original = navigation.startSession
        function startSession(workspaceId, options) {
          if (workspaceId !== undefined || options !== undefined || lifetime.signal.aborted) {
            return Reflect.apply(original, this, arguments)
          }
          if (!globalCreateAllowed) return onFailure('forbidden')

          const signal = AbortSignal.any([lifetime.signal, ctx.layout.beginNavigation()])
          const open = (id) => {
            if (signal.aborted) return
            if (typeof id !== 'string' || !id) return onFailure('unavailable')
            if (!globalCreateAllowed) return onFailure('forbidden')

            // whenAccess invokes the callback synchronously for a current grant.
            // A click checks once. A later grant must never replay that click.
            let workspaceCreateAllowed = false
            const stop = navigation.whenAccess(id, 'session/create', () => {
              workspaceCreateAllowed = true
              return () => {}
            })
            stop()
            if (!workspaceCreateAllowed) return onFailure('forbidden')
            return original.call(this, id)
          }
          const failed = (error) => {
            if (!signal.aborted) onFailure('unavailable', error)
          }
          let target
          try {
            target = getDefaultWorkspaceId(signal)
          } catch (error) {
            failed(error)
            return
          }
          if (target && typeof target.then === 'function') {
            void Promise.resolve(target).then(open).catch(failed)
          } else {
            open(target)
          }
        }

        Object.defineProperty(navigation, 'startSession', {
          configurable: true, writable: true, enumerable: own?.enumerable ?? false, value: startSession,
        })
        yield () => {
          lifetime.abort()
          if (Object.getOwnPropertyDescriptor(navigation, 'startSession')?.value !== startSession) return
          if (own) Object.defineProperty(navigation, 'startSession', own)
          else Reflect.deleteProperty(navigation, 'startSession')
        }
      }, 'default-chat: new session target')
    }

    const zh = {
      chats: '对话', projects: '项目', directory: '默认对话目录',
      hint: '点击侧边栏顶部的「新会话」时使用此目录。这里的会话显示在「对话」分组中。',
      choose: '选择目录', save: '保存', saving: '保存中…', saved: '已保存',
      invalid: '请选择一个已有的文件夹，或输入它的完整路径。',
      conflict: '设置未能保存。请核对当前目录后重试。',
      unavailable: '无法打开默认对话目录。请在「设置 → 通用设置」中检查路径。',
      forbidden: '当前没有在默认对话目录新建会话的权限。', close: '关闭',
    }
    const en = {
      chats: 'Chats', projects: 'Projects', directory: 'Default chat directory',
      hint: 'New Session opens here. Find conversations from this directory under Chats in the sidebar.',
      choose: 'Choose folder', save: 'Save', saving: 'Saving…', saved: 'Saved',
      invalid: 'Choose an existing folder or enter its full path.',
      conflict: 'Could not save the setting. Check the current directory and retry.',
      unavailable: 'Could not open the default chat directory. Check the path in Settings → General.',
      forbidden: 'You do not have permission to start a session in the default chat directory.', close: 'Close',
    }

    const styles = `
      .default-chat-setting { padding:16px 0; border-bottom:.5px solid var(--dsw-alias-border-l2); }
      .default-chat-setting label { font-size:14px; line-height:20px; }
      .default-chat-setting p { margin:4px 0 10px; color:var(--dsw-alias-label-secondary); font-size:12px; line-height:18px; }
      .default-chat-fields { display:flex; align-items:center; flex-wrap:wrap; gap:6px; }
      .default-chat-fields input, .default-chat-fields button, .default-chat-alert button { font:inherit; color:inherit; }
      .default-chat-fields input, .default-chat-fields button { height:32px; border:1px solid var(--dsw-alias-border-l2); border-radius:6px; background:transparent; }
      .default-chat-fields input { flex:1 1 180px; min-width:0; padding:0 8px; font-size:13px; }
      .default-chat-fields button { padding:0 10px; font-size:13px; cursor:pointer; }
      .default-chat-fields button:hover:enabled { background:var(--dsw-alias-interactive-bg-hover); }
      .default-chat-fields button:disabled { opacity:.5; cursor:default; }
      .default-chat-setting [role=status], .default-chat-setting [role=alert] { margin-top:6px; font-size:12px; }
      .default-chat-alert { position:fixed; inset:auto 12px 24px; width:fit-content; max-width:calc(100vw - 24px); margin:auto; padding:9px 12px; display:flex; gap:12px; align-items:center; z-index:100; border-radius:8px; border:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); font-size:13px; pointer-events:auto; }
      .default-chat-alert button { background:none; border:0; cursor:pointer; }
    `

    return {
      inject: ['slots', 'locale', 'configForms', 'workspaces', 'uiWorkspace', 'layout', 'remoteAccess', 'remote'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(ns, { en, zh }))
        const form = ctx.configForms.get(entry)
        const subscribe = listener => form.subscribe(listener)
        const snapshot = () => form.getSnapshot()
        const useForm = () => React.useSyncExternalStore(subscribe, snapshot)
        const findWorkspace = path => ctx.workspaces.list.getSnapshot().items.find(item => item.path === path)
        const configuredPath = () => snapshot().value?.directory
        let showFailure

        function getDefaultWorkspaceId(signal) {
          const path = configuredPath()
          if (!path && snapshot().status === 'loading') {
            return ctx.configForms.describe().ensure().then(() => {
              if (!signal.aborted && configuredPath()) return getDefaultWorkspaceId(signal)
            })
          }
          if (!path) return undefined
          const existing = findWorkspace(path)
          if (existing) return existing.workspaceId
          return ctx.workspaces.create({ path }).then(workspace => {
            if (!signal.aborted && path === configuredPath()) return workspace.workspaceId
          })
        }
        installDefaultChatStart(ctx, getDefaultWorkspaceId, reason => showFailure?.(reason))

        function ChatSidebar({ t, useWorkspaces }) {
          const path = useForm().value?.directory
          const workspaceId = useWorkspaces(state => state.phase === 'ready' && state.state !== 'loading'
            ? state.items.find(item => item.path === path)?.workspaceId : undefined)
          React.useEffect(() => {
            if (!workspaceId) return
            function expandFirstVisit() {
              const browser = ctx.slots.entriesOfSlot('sidebar.workspaces')[0]
              if (browser?.locale !== 'workspace') return
              const store = browser.store?.create()
              const expansion = store?.getSnapshot().groupExpansion
              if (expansion && !Object.hasOwn(expansion, workspaceId)) store.actions.setGroupExpanded(workspaceId, true)
            }
            expandFirstVisit()
            return ctx.slots.subscribe('sidebar.workspaces', expandFirstVisit)
          }, [workspaceId])
          const [message, setMessage] = React.useState(null)
          React.useEffect(() => {
            showFailure = reason => setMessage({ reason })
            return () => { showFailure = undefined }
          }, [])
          React.useEffect(() => {
            if (!message) return
            const timer = window.setTimeout(() => setMessage(null), 7000)
            return () => window.clearTimeout(timer)
          }, [message])
          return h(React.Fragment, null,
            h('style', null, styles + defaultChatGroupCss(workspaceId, t('chats'), t('projects'))),
            message && h('div', { className: 'default-chat-alert', role: 'alert' }, t(message.reason),
              h('button', { type: 'button', 'aria-label': t('close'), onClick: () => setMessage(null) }, '×')),
          )
        }

        function DirectorySetting({ t, renderFactorySlot }) {
          const state = useForm()
          const [draft, setDraft] = React.useState(null)
          const [feedback, setFeedback] = React.useState('')
          const [busy, setBusy] = React.useState(false)
          const saving = React.useRef(false)
          const [pickerOpen, setPickerOpen] = React.useState(false)
          const anchor = React.useRef(null)
          const inputId = React.useId()
          const saved = state.value?.directory ?? ''
          const value = draft?.text ?? saved
          const disabled = busy || !state.writable || state.status !== 'ready'
          function edit(text) {
            setDraft(previous => ({ text, revision: previous?.revision ?? state.revision }))
            setFeedback('')
          }
          async function save(event) {
            event.preventDefault()
            if (disabled || !draft || saving.current) return
            saving.current = true
            setBusy(true)
            setFeedback('')
            const raw = draft.text.trim()
            const home = ctx.remote.$host.home
            const path = home && (raw === '~' || raw.startsWith('~/')) ? home + raw.slice(1) : raw
            try {
              // The host checks the directory and resolves symlinks, aliases, and trailing slashes.
              const workspace = await ctx.workspaces.create({ path })
              const accepted = await form.mutate([{ op: 'set', path: ['directory'], value: workspace.path }], draft.revision)
              if (accepted) {
                setDraft(null)
                setFeedback('saved')
              } else {
                setDraft({ text: draft.text, revision: snapshot().revision })
                setFeedback('conflict')
              }
            } catch (error) {
              setFeedback(error?.rpcError?.code === 'workspace/invalid-path' ? 'invalid' : 'conflict')
            } finally {
              saving.current = false
              setBusy(false)
            }
          }
          return h('form', { className: 'default-chat-setting', onSubmit: save },
            h('label', { htmlFor: inputId }, t('directory')),
            h('p', { id: inputId + '-hint' }, t('hint')),
            h('div', { className: 'default-chat-fields' },
              h('input', { id: inputId, value, type: 'text', dir: 'auto', autoComplete: 'off', spellCheck: false,
                disabled, 'aria-describedby': inputId + '-hint', 'aria-invalid': feedback === 'invalid',
                onChange: event => edit(event.target.value) }),
              h('button', { ref: anchor, type: 'button', disabled, 'aria-expanded': pickerOpen,
                onClick: () => setPickerOpen(open => !open) }, t('choose')),
              h('button', { type: 'submit', disabled: disabled || !value.trim() || value === saved }, t(busy ? 'saving' : 'save'))),
            feedback && h('div', { role: feedback === 'saved' ? 'status' : 'alert' }, t(feedback)),
            renderFactorySlot('workspace.picker', {
              open: pickerOpen, anchorRef: anchor, selectedId: findWorkspace(value)?.workspaceId,
              onPick(id) {
                const selected = ctx.workspaces.list.getSnapshot().items.find(item => item.workspaceId === id)
                if (selected) edit(selected.path)
                setPickerOpen(false)
              },
              onClose: () => setPickerOpen(false),
            }),
          )
        }
        for (const [name, component] of [['shell.overlay', ChatSidebar], ['settings.general.item', DirectorySetting]]) {
          ctx.slots.inject(name, () => ctx.slots.register({ name, id: entry, order: 5, locale: ns }, component))
        }
      },
    }
  },
})
