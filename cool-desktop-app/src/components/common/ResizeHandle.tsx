import React, { useRef, useEffect, useState } from 'react';

interface ResizeHandleProps {
  direction: 'horizontal' | 'vertical';
  onResize: (delta: number) => void;
  style?: React.CSSProperties;
}

export const ResizeHandle: React.FC<ResizeHandleProps> = ({
  direction,
  onResize,
  style = {},
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const startPos = useRef<number>(0);

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const currentPos = direction === 'horizontal' ? e.clientX : e.clientY;
      const delta = currentPos - startPos.current;
      startPos.current = currentPos;
      onResize(delta);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, direction, onResize]);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    startPos.current = direction === 'horizontal' ? e.clientX : e.clientY;
    document.body.style.cursor = direction === 'horizontal' ? 'ew-resize' : 'ns-resize';
    document.body.style.userSelect = 'none';
  };

  const baseStyle: React.CSSProperties = {
    position: 'absolute',
    zIndex: 100,
    transition: isDragging ? 'none' : 'background 0.2s',
  };

  if (direction === 'horizontal') {
    return (
      <div
        onMouseDown={handleMouseDown}
        style={{
          ...baseStyle,
          top: 0,
          bottom: 0,
          width: '4px',
          cursor: 'ew-resize',
          background: isDragging
            ? 'rgba(88, 166, 255, 0.5)'
            : 'transparent',
          ...style,
        }}
        onMouseEnter={(e) => {
          if (!isDragging) {
            e.currentTarget.style.background = 'rgba(88, 166, 255, 0.3)';
          }
        }}
        onMouseLeave={(e) => {
          if (!isDragging) {
            e.currentTarget.style.background = 'transparent';
          }
        }}
      />
    );
  }

  return (
    <div
      onMouseDown={handleMouseDown}
      style={{
        ...baseStyle,
        left: 0,
        right: 0,
        height: '4px',
        cursor: 'ns-resize',
        background: isDragging
          ? 'rgba(88, 166, 255, 0.5)'
          : 'transparent',
        ...style,
      }}
      onMouseEnter={(e) => {
        if (!isDragging) {
          e.currentTarget.style.background = 'rgba(88, 166, 255, 0.3)';
        }
      }}
      onMouseLeave={(e) => {
        if (!isDragging) {
          e.currentTarget.style.background = 'transparent';
        }
      }}
    />
  );
};
