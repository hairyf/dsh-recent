import { PLUGIN_ID } from './constants'

/** Match native workspace rows through public theme tokens, never CSS-module hashes. */
export function mountRecentStyles() {
  const style = document.createElement('style')
  style.dataset.plugin = PLUGIN_ID
  style.dataset.pluginCss = PLUGIN_ID
  style.textContent = `
.dsh-recent { flex: none; pointer-events: auto; margin-bottom: 4px; }
.dsh-recent:has(> [data-hide-others]) + :has(> [role="tree"]) { display: none; }
/* DSH puts nested workspaces in role=group; the default's own sessions are siblings. */
.dsh-recent + * [data-dsh-recent-default] > :not([role="group"]) { display: none; }
.dsh-recent + * [data-dsh-recent-default]:not(:has(> [role="group"])) { display: none; }
.dsh-recent button { box-sizing: border-box; display: flex; align-items: center; width: 100%; border: 0; border-radius: var(--dsw-radius-md); background: transparent; color: var(--dsw-alias-label-primary); padding: 0 8px; font: inherit; text-align: start; cursor: pointer; user-select: none; }
.dsh-recent .dsh-recent-header, .dsh-recent .dsh-recent-row { display: flex; align-items: center; box-sizing: border-box; height: 32px; border-radius: var(--dsw-radius-md); border-inline: var(--dsh-sidebar-paint-inset, 0px) solid transparent; background-clip: padding-box; padding-inline-end: 8px; }
.dsh-recent .dsh-recent-row { margin-top: 2px; }
.dsh-recent .dsh-recent-toggle, .dsh-recent .dsh-recent-open { height: 100%; flex: 1; min-width: 0; padding: 0; padding-inline-start: calc(var(--dsh-sidebar-row-padding, 8px) - var(--dsh-sidebar-paint-inset, 0px)); }
.dsh-recent .dsh-recent-toggle { gap: var(--dsh-sidebar-label-gap, 6px); color: var(--dsw-alias-label-tertiary); }
.dsh-recent .dsh-recent-toggle .dsh-recent-leading svg:first-child { width: 14px; height: 14px; }
.dsh-recent .dsh-recent-toggle .dsh-recent-leading svg:last-child { display: none; transition: transform 150ms var(--ds-ease-in-out, ease-in-out); }
.dsh-recent .dsh-recent-list { display: grid; grid-template-rows: 1fr; transition: grid-template-rows 200ms ease-out, opacity 100ms ease-out, visibility 0s; }
.dsh-recent .dsh-recent-list[inert] { grid-template-rows: 0fr; opacity: 0; visibility: hidden; transition-delay: 0s, 0s, 200ms; }
.dsh-recent .dsh-recent-hover-group { position: relative; min-height: 0; min-width: 0; overflow: hidden; }
.dsh-recent .dsh-recent-content { position: relative; min-height: 0; min-width: 0; overflow: hidden; }
@media (prefers-reduced-motion: reduce) {
  .dsh-recent .dsh-recent-list, .dsh-recent .dsh-recent-toggle .dsh-recent-leading svg:last-child { transition: none; }
}
.dsh-recent .dsh-recent-toggle[aria-expanded="true"] .dsh-recent-leading svg:last-child { transform: rotate(90deg); }
.dsh-recent .dsh-recent-actions { display: flex; align-items: center; flex: none; gap: 12px; height: 20px; }
.dsh-recent .dsh-recent-actions button { width: 24px; height: 24px; margin: -4px; padding: 0; justify-content: center; color: var(--dsw-alias-label-tertiary); border-radius: var(--dsw-radius-xs); }
.dsh-recent .dsh-recent-actions svg { width: 14px; height: 14px; }
.dsh-recent .dsh-recent-actions button:hover { color: var(--dsw-alias-label-primary); }
.dsh-recent .dsh-recent-rest { display: inline-flex; gap: 6px; align-items: center; flex: none; }
.dsh-recent .dsh-recent-pin { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 20px; color: var(--dsw-alias-label-caption); }
.dsh-recent :is(.dsh-recent-header, .dsh-recent-row):has([aria-haspopup][aria-expanded="true"]) { background-color: var(--dsw-alias-interactive-bg-hover); }
/* Only suppress the native selection paint while Recent owns this navigation. */
.dsh-recent:has(.dsh-recent-list:not([inert]) [aria-current="page"]) + * [role="treeitem"][aria-selected="true"]:not(:hover, :focus-visible) { background-color: transparent; }
@media (hover: hover) {
  .dsh-recent :is(.dsh-recent-row, .dsh-recent-header):hover { background-color: var(--dsw-alias-interactive-bg-hover); }
  .dsh-recent .dsh-recent-header:is(:hover, :has(:focus-visible)) .dsh-recent-leading svg:first-child { display: none; }
  .dsh-recent .dsh-recent-header:is(:hover, :has(:focus-visible)) .dsh-recent-leading svg:last-child { display: block; }
  .dsh-recent :is(.dsh-recent-row, .dsh-recent-header):not(:hover, :has(:focus-visible, [aria-haspopup][aria-expanded="true"])) .dsh-recent-actions { display: none; }
  .dsh-recent .dsh-recent-row:is(:hover, :has(:focus-visible, [aria-haspopup][aria-expanded="true"])) .dsh-recent-rest { display: none; }
}
@media (hover: none) {
  .dsh-recent .dsh-recent-rest { display: none; }
}
.dsh-recent .dsh-recent-row:has([aria-current="page"]) { background-color: var(--dsw-alias-interactive-bg-active); }
.dsh-recent .dsh-recent-leading { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 16px; height: 20px; color: var(--dsw-alias-label-tertiary); }
.dsh-recent .dsh-recent-toggle svg { display: block; flex: none; }
.dsh-recent .dsh-recent-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; line-height: 20px; }
.dsh-recent .dsh-recent-row .dsh-recent-title { margin: 0 12px 0 var(--dsh-sidebar-label-gap, 6px); }
.dsh-recent .dsh-recent-time { flex: none; margin-inline-end: -1px; color: var(--dsw-alias-label-tertiary); font-size: 10px; line-height: 16px; }
.dsh-recent .dsh-recent-overflow { height: 28px; border-radius: var(--dsw-radius-sm); padding-inline-start: calc(var(--dsh-sidebar-row-padding, 8px) + 16px + var(--dsh-sidebar-label-gap, 6px)); color: var(--dsw-alias-label-tertiary); font-size: 12px; }
.dsh-recent .dsh-recent-overflow:hover { color: var(--dsw-alias-label-secondary); }
.dsh-recent button:focus-visible { outline: 2px solid var(--dsw-alias-label-primary); outline-offset: -2px; }
.dsh-recent .dsh-recent-message { margin: 4px 8px 8px 28px; font-size: 12px; color: var(--dsw-alias-label-tertiary); }
.dsh-recent .dsh-recent-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.dsh-recent-hover { display: flex; flex-direction: column; gap: 8px; }
.dsh-recent-hover .dsh-recent-hover-title { font-size: 14px; line-height: 20px; color: var(--dsw-alias-hovercard-label-primary); overflow-wrap: break-word; }
.dsh-recent-hover .dsh-recent-hover-workspace { font-size: 12px; line-height: 16px; color: var(--dsw-alias-hovercard-label-secondary); overflow-wrap: break-word; }
.dsh-recent-hover .dsh-recent-hover-time { font-size: 12px; line-height: 16px; color: var(--dsw-alias-hovercard-label-secondary); }
.dsh-recent-hover .dsh-recent-hover-status { display: flex; align-items: center; gap: 8px; font-size: 12px; line-height: 20px; color: var(--dsw-alias-hovercard-label-tertiary); }
`
  document.head.append(style)
  return () => style.remove()
}
