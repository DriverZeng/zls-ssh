import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TerminalPanel } from './TerminalPanel';
import { useSessionStore } from '../../stores/sessionStore';

// 终端宿主：为每个 session 创建持久化的终端实例，并通过 appendChild
// 将其移动到对应 pane 的插槽中。移动 DOM 节点不会触发 React unmount，
// 所以 xterm 实例、SSH 连接、滚动历史都会保留。
export const TerminalHost: React.FC<{ hidden: boolean }> = ({ hidden }) => {
  const sessions = useSessionStore((s) => s.sessions);
  const panes = useSessionStore((s) => s.panes);
  const layout = useSessionStore((s) => s.layout);

  // Stable per-session container: 为每个 session 创建一个持久化的 DOM 容器
  const containersRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const [, setVersion] = useState(0);
  const holderRef = useRef<HTMLDivElement>(null);

  // 懒加载创建（并缓存）一个 session 的稳定容器
  const getContainer = useCallback((sessionId: string): HTMLDivElement => {
    let el = containersRef.current.get(sessionId);
    if (!el) {
      el = document.createElement('div');
      el.style.width = '100%';
      el.style.height = '100%';
      containersRef.current.set(sessionId, el);
    }
    return el;
  }, []);

  // 收集当前在布局中显示的所有 sessionIds
  const visibleSessionIds = new Set<string>();
  for (const pane of panes.values()) {
    if (pane.activeTabId) {
      const activeTab = pane.tabs.find((t) => t.tabId === pane.activeTabId);
      if (activeTab) {
        visibleSessionIds.add(activeTab.sessionId);
      }
    }
  }

  // 强制初始渲染后更新，确保 holder/slot refs 存在
  useEffect(() => {
    setVersion((v) => v + 1);
  }, []);

  // 将每个 session 的稳定容器移动到其对应的插槽（如果在布局中）
  // 或移动到隐藏容器（后台）
  useLayoutEffect(() => {
    sessions.forEach((session) => {
      const container = getContainer(session.sessionId);

      // 找到该 session 应该显示在哪个 pane 的插槽中
      let targetSlot: HTMLElement | null = null;

      for (const [paneId, pane] of panes.entries()) {
        const activeTab = pane.tabs.find((t) => t.tabId === pane.activeTabId);
        if (activeTab && activeTab.sessionId === session.sessionId) {
          // 找到对应的插槽
          targetSlot = document.getElementById(`terminal-slot-${paneId}`);
          break;
        }
      }

      // 如果找到插槽，移动到插槽；否则移动到隐藏容器
      const target = targetSlot ?? holderRef.current;
      if (target && container.parentElement !== target) {
        target.appendChild(container);
      }
    });

    // 清理已删除 session 的容器
    for (const [sessionId, el] of containersRef.current) {
      if (!sessions.has(sessionId)) {
        el.remove();
        containersRef.current.delete(sessionId);
      }
    }
  });

  // 布局改变后，触发终端重新适应大小
  useLayoutEffect(() => {
    const raf = requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    return () => cancelAnimationFrame(raf);
  }, [layout, hidden, panes]);

  return (
    <div style={{ width: '100%', height: '100%', display: hidden ? 'none' : 'block' }}>
      {/* 隐藏容器：保持后台终端挂载（SSH 保持活跃）。
          使用非零尺寸 + visibility:hidden 替代 width:0/height:0。
          避免 xterm.js 在 0 列宽的终端缓冲区中写入数据，
          导致每个字符都换行 → 回到前台后提示符变成竖排。 */}
      <div ref={holderRef} style={{ position: 'absolute', left: '-9999px', width: 800, height: 600, visibility: 'hidden', pointerEvents: 'none' }} />

      {/* 为每个 session 创建一个持久化的终端，通过 portal 放入稳定容器。
          容器永不改变，所以终端永不卸载。 */}
      {Array.from(sessions.values()).map((session) => {
        const isVisible = visibleSessionIds.has(session.sessionId);
        return createPortal(
          <TerminalPanel sessionId={session.sessionId} isActive={isVisible && !hidden} />,
          getContainer(session.sessionId),
          session.sessionId
        );
      })}
    </div>
  );
};

export default TerminalHost;
