import React, { useRef, useState } from 'react';
import { useSessionStore, type LayoutNode } from '../../stores/sessionStore';
import PaneContainer from './PaneContainer';
import { Icon } from '../common/Icon';
import { motion } from 'framer-motion';

interface PaneLayoutProps {
  node: LayoutNode;
}

// 递归渲染 LayoutNode 树
const PaneLayoutRenderer: React.FC<PaneLayoutProps> = ({ node }) => {
  const resizePane = useSessionStore((state) => state.resizePane);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  if (node.type === 'pane') {
    // 叶子节点：渲染一个 Pane 容器
    return <PaneContainer paneId={node.paneId} />;
  }

  // Split 节点：递归渲染子节点，并在中间插入分隔条
  const { direction, children, sizes } = node;
  const isRow = direction === 'row';

  const handleMouseDown = (index: number) => (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);

    const startPos = isRow ? e.clientX : e.clientY;
    const container = containerRef.current;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    const containerSize = isRow ? containerRect.width : containerRect.height;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const currentPos = isRow ? moveEvent.clientX : moveEvent.clientY;
      const offset = currentPos - startPos;
      const delta = offset / containerSize;

      resizePane(node.id, index, delta);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  return (
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        flexDirection: isRow ? 'row' : 'column',
        width: '100%',
        height: '100%',
        position: 'relative',
      }}
    >
      {children.map((child, index) => (
        <React.Fragment key={child.id}>
          <div
            style={{
              flex: sizes[index],
              minWidth: isRow ? '50px' : undefined,
              minHeight: !isRow ? '50px' : undefined,
              overflow: 'hidden',
              position: 'relative',
            }}
          >
            <PaneLayoutRenderer node={child} />
          </div>

          {/* 分隔条 */}
          {index < children.length - 1 && (
            <div
              onMouseDown={handleMouseDown(index)}
              style={{
                flexShrink: 0,
                width: isRow ? '4px' : '100%',
                height: isRow ? '100%' : '4px',
                cursor: isRow ? 'col-resize' : 'row-resize',
                backgroundColor: isDragging ? '#C4612F' : '#E7E1D7',
                transition: isDragging ? 'none' : 'background-color 0.2s',
                position: 'relative',
                zIndex: 10,
              }}
              onMouseEnter={(e) => {
                if (!isDragging) {
                  (e.target as HTMLDivElement).style.backgroundColor = '#C4612F';
                }
              }}
              onMouseLeave={(e) => {
                if (!isDragging) {
                  (e.target as HTMLDivElement).style.backgroundColor = '#E7E1D7';
                }
              }}
            />
          )}
        </React.Fragment>
      ))}
    </div>
  );
};

// 主入口组件
const PaneLayout: React.FC = () => {
  const layout = useSessionStore((state) => state.layout);

  if (!layout) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          color: 'var(--text-secondary)',
          fontSize: '14px',
          gap: '20px'
        }}
      >
        <div
          style={{
            width: '96px',
            height: '96px',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '1px solid var(--accent-color)',
            background: 'radial-gradient(circle, rgba(0,240,255,0.08), transparent)',
            color: 'var(--accent-color)',
            boxShadow: '0 0 30px var(--glow-accent)',
          }}
        >
          <Icon name="VscTerminal" size={44} />
        </div>
        <div
          className="gradient-text"
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '20px',
            fontWeight: 700,
            letterSpacing: '2px',
          }}
        >
          NO ACTIVE SESSION
        </div>
        <div style={{ fontFamily: 'var(--font-hud)', letterSpacing: '1px' }}>
          Create a new SSH session to get started
        </div>
        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', opacity: 0.7 }}>
          Click the + button in the Sessions panel
        </div>
      </motion.div>
    );
  }

  return <PaneLayoutRenderer node={layout} />;
};

export default PaneLayout;
