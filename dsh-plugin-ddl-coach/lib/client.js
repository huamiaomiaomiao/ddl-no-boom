/**
 * DSH Web Client half for dsh-plugin-ddl-coach.
 *
 * Adds a left-sidebar row and a root main page. The page embeds the static DDL
 * app from 127.0.0.1:8787 (started by the Host half) in a sandboxed iframe.
 */
window.__ModuleLoader__.load({
  id: 'dsh-plugin-ddl-coach',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState } = React;

    const PANEL_ID = 'ddl-app';
    const APP_URL = 'http://127.0.0.1:8787/';
    const CSS_VAR = (name, fallback) => `var(${name}, ${fallback})`;

    function DdlGlyph({ size = 16, active = false }) {
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          style: { color: active ? 'var(--dsw-alias-brand-primary)' : 'currentColor' },
          'aria-hidden': 'true'
        },
        [
          h('path', { key: 'book', d: 'M4 5.2A2.2 2.2 0 0 1 6.2 3H20v16H6.2A2.2 2.2 0 0 0 4 21.2V5.2z' }),
          h('path', { key: 'line', d: 'M4 18.2A2.2 2.2 0 0 1 6.2 16H20M8 7.5h7M8 11h5' }),
          h('path', { key: 'spark', d: 'M17.5 14.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z', strokeWidth: 1.2 })
        ]
      );
    }

    function SidebarEntry(props) {
      const ref = useRef(null);

      useEffect(() => {
        const node = ref.current;
        if (node === null) return undefined;
        // The icon slot only covers the glyph; the label belongs to the shell's
        // button. Listen on the whole row so clicking either one opens the page.
        const host = node.closest('button');
        if (host === null) return undefined;
        const open = () => {
          if (typeof props.onSelect === 'function') props.onSelect();
        };
        host.addEventListener('click', open);
        return () => host.removeEventListener('click', open);
      }, [props.onSelect]);

      return h(
        'span',
        {
          ref,
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            height: '100%',
            color: props.active ? 'var(--dsw-alias-brand-primary)' : 'currentColor'
          }
        },
        h(DdlGlyph, { size: props.size || 16, active: props.active === true })
      );
    }

    const toolbarStyle = {
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      flex: '0 0 auto',
      padding: `calc(var(--dsh-frame-top-clearance, 0px) + 8px) 12px 8px`,
      borderBottom: `1px solid ${CSS_VAR('--dsw-alias-border-l1', '#e3e7df')}`,
      background: CSS_VAR('--dsw-alias-bg-layer-1', '#fbfbf8'),
      color: CSS_VAR('--dsw-alias-label-primary', '#1e2b23'),
      fontFamily: 'var(--dsw-alias-font-family, system-ui, sans-serif)',
      fontSize: 12,
      lineHeight: 1.4
    };

    const buttonStyle = {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 26,
      padding: '3px 8px',
      border: `1px solid ${CSS_VAR('--dsw-alias-border-l1', '#dfe5da')}`,
      borderRadius: 6,
      background: 'transparent',
      color: 'inherit',
      font: 'inherit',
      cursor: 'pointer',
      textDecoration: 'none',
      whiteSpace: 'nowrap'
    };

    function DdlPage() {
      const [reloadKey, setReloadKey] = useState(0);
      const [server, setServer] = useState('checking');

      useEffect(() => {
        let cancelled = false;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        fetch(`${APP_URL}api/community/health`, {
          mode: 'no-cors',
          cache: 'no-store',
          signal: controller.signal
        })
          .then(() => {
            if (!cancelled) setServer('ready');
          })
          .catch(() => {
            if (!cancelled) setServer('down');
          })
          .finally(() => clearTimeout(timer));
        return () => {
          cancelled = true;
          clearTimeout(timer);
          controller.abort();
        };
      }, [reloadKey]);

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            minHeight: 520,
            minWidth: 0,
            overflow: 'hidden',
            background: CSS_VAR('--dsw-alias-bg-base', '#f6f6f0')
          }
        },
        [
          h(
            'div',
            { key: 'toolbar', style: toolbarStyle },
            [
              h(DdlGlyph, { key: 'glyph', size: 18, active: true }),
              h(
                'div',
                { key: 'title', style: { display: 'flex', flexDirection: 'column', minWidth: 0, gap: 1 } },
                [
                  h('strong', { key: 'name', style: { fontSize: 12.5, fontWeight: 650, letterSpacing: '-.01em' } }, 'DDL 不爆炸'),
                  h(
                    'span',
                    {
                      key: 'meta',
                      style: {
                        fontSize: 10,
                        color: CSS_VAR('--dsw-alias-label-secondary', '#728078'),
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }
                    },
                    server === 'down'
                      ? '本地服务未连接 · 请刷新或启动 8787'
                      : server === 'checking'
                        ? '正在连接本地应用 127.0.0.1:8787…'
                        : 'DSH 内嵌版 · 127.0.0.1:8787 · 数据独立'
                  )
                ]
              ),
              h('div', { key: 'space', style: { flex: 1 } }),
              h(
                'button',
                {
                  key: 'refresh',
                  type: 'button',
                  style: buttonStyle,
                  onClick: () => setReloadKey((value) => value + 1),
                  title: '重新加载应用'
                },
                '刷新'
              ),
              h(
                'a',
                {
                  key: 'external',
                  href: APP_URL,
                  target: '_blank',
                  rel: 'noreferrer noopener',
                  style: buttonStyle,
                  title: '在系统浏览器中打开'
                },
                '新窗口'
              )
            ]
          ),
          h(
            'div',
            {
              key: 'stage',
              style: {
                flex: '1 1 auto',
                minHeight: 0,
                position: 'relative',
                display: 'flex',
                background: '#f6f5ed'
              }
            },
            server === 'down'
              ? h(
                  'div',
                  {
                    key: 'offline',
                    style: {
                      flex: 1,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 10,
                      padding: 28,
                      textAlign: 'center',
                      color: CSS_VAR('--dsw-alias-label-primary', '#1e2b23'),
                      fontFamily: 'var(--dsw-alias-font-family, system-ui, sans-serif)'
                    }
                  },
                  [
                    h('strong', { key: 't', style: { fontSize: 17 } }, '本地应用还没有启动'),
                    h(
                      'p',
                      {
                        key: 'b',
                        style: {
                          margin: 0,
                          maxWidth: 560,
                          fontSize: 12.5,
                          lineHeight: 1.7,
                          color: CSS_VAR('--dsw-alias-label-secondary', '#6c7b72')
                        }
                      },
                      '在项目根目录运行 node community-server/server.mjs，然后点「重试」。如果 8787 被其他程序占用，先关闭占用程序。'
                    ),
                    h(
                      'div',
                      { key: 'a', style: { display: 'flex', gap: 8, marginTop: 4 } },
                      [
                        h(
                          'button',
                          {
                            key: 'retry',
                            type: 'button',
                            style: buttonStyle,
                            onClick: () => {
                              setServer('checking');
                              setReloadKey((value) => value + 1);
                            }
                          },
                          '重试'
                        ),
                        h(
                          'a',
                          {
                            key: 'ext',
                            href: APP_URL,
                            target: '_blank',
                            rel: 'noreferrer noopener',
                            style: buttonStyle
                          },
                          '在浏览器打开'
                        )
                      ]
                    )
                  ]
                )
              : h('iframe', {
                  key: reloadKey,
                  src: APP_URL,
                  title: 'DDL 不爆炸 · 学习控制台',
                  allow: 'clipboard-write; downloads',
                  sandbox: 'allow-scripts allow-same-origin allow-forms allow-downloads allow-modals allow-popups',
                  referrerPolicy: 'no-referrer',
                  style: {
                    display: 'block',
                    flex: '1 1 auto',
                    width: '100%',
                    height: '100%',
                    minHeight: 0,
                    border: 0,
                    background: '#f6f5ed'
                  }
                })
          )
        ]
      );
    }

    const inject = ['slots', 'layout'];

    function apply(ctx) {
      const selectPanel = () => {
        try {
          ctx.layout.selectPanel(PANEL_ID);
        } catch (error) {
          try {
            const layout = ctx.get('layout');
            if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(PANEL_ID);
          } catch (inner) {
            // The sidebar shell also selects the matching main panel on click.
          }
        }
      };

      const Entry = (props) => h(SidebarEntry, Object.assign({}, props, { onSelect: selectPanel }));

      ctx.slots.inject('main', () =>
        ctx.slots.register(
          { name: 'main', key: PANEL_ID },
          DdlPage
        )
      );
      ctx.slots.inject('sidebar.panellist', () =>
        ctx.slots.register(
          {
            name: 'sidebar.panellist',
            id: PANEL_ID,
            order: 2,
            label: () => 'DDL 不爆炸'
          },
          Entry
        )
      );
    }

    return { inject, apply };
  }
});
