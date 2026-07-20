import React, { useRef, useState } from 'react';
import { useSessionStore, type LayoutNode } from '../../stores/sessionStore';
import PaneContainer from './PaneContainer';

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
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#5C635D',
          fontFamily: 'Inter, sans-serif',
          fontSize: '14px',
        }}
      >
        No active sessions. Connect to a server to get started.
      </div>
    );
  }

  return <PaneLayoutRenderer node={layout} />;
};

export default PaneLayout;
