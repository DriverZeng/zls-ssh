import React, { useState, useEffect } from 'react';

export const Live2DWidget: React.FC = () => {
  const [visible, setVisible] = useState(true);
  const [message, setMessage] = useState('');
  const [position, setPosition] = useState({ x: 0, y: 0 });

  const messages = [
    '欢迎使用 DriverZeng-Tmux！',
    '正在监控系统性能...',
    'SSH 连接就绪！',
    '记得定期保存配置哦~',
    '快捷键 Shift+? 查看帮助',
  ];

  useEffect(() => {
    const interval = setInterval(() => {
      const randomMessage = messages[Math.floor(Math.random() * messages.length)];
      setMessage(randomMessage);
      setTimeout(() => setMessage(''), 3000);
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  // Simple idle animation
  useEffect(() => {
    const interval = setInterval(() => {
      setPosition({
        x: Math.sin(Date.now() / 1000) * 10,
        y: Math.cos(Date.now() / 2000) * 5,
      });
    }, 50);

    return () => clearInterval(interval);
  }, []);

  if (!visible) return null;

  return (
    <div
      style={{
        position: 'fixed',
        right: '20px',
        bottom: '20px',
        zIndex: 9999,
        transform: `translate(${position.x}px, ${position.y}px)`,
        transition: 'transform 0.05s linear',
      }}
    >
      {/* Speech Bubble */}
      {message && (
        <div
          style={{
            position: 'absolute',
            bottom: '100%',
            right: '0',
            marginBottom: '12px',
            background: 'linear-gradient(135deg, rgba(88, 166, 255, 0.95), rgba(168, 85, 247, 0.95))',
            backdropFilter: 'blur(10px)',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            borderRadius: '12px',
            padding: '12px 16px',
            maxWidth: '200px',
            fontSize: '13px',
            color: 'white',
            fontWeight: 500,
            boxShadow: '0 4px 20px rgba(88, 166, 255, 0.3)',
            animation: 'fadeIn 0.3s ease',
          }}
        >
          {message}
          <div
            style={{
              position: 'absolute',
              bottom: '-8px',
              right: '24px',
              width: '16px',
              height: '16px',
              background: 'linear-gradient(135deg, rgba(88, 166, 255, 0.95), rgba(168, 85, 247, 0.95))',
              transform: 'rotate(45deg)',
              borderRight: '1px solid rgba(255, 255, 255, 0.2)',
              borderBottom: '1px solid rgba(255, 255, 255, 0.2)',
            }}
          />
        </div>
      )}

      {/* Character - Cute animated avatar */}
      <div
        style={{
          width: '120px',
          height: '140px',
          background: 'linear-gradient(180deg, rgba(88, 166, 255, 0.1) 0%, rgba(168, 85, 247, 0.1) 100%)',
          backdropFilter: 'blur(10px)',
          border: '2px solid rgba(88, 166, 255, 0.3)',
          borderRadius: '20px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          transition: 'all 0.3s ease',
          position: 'relative',
          overflow: 'hidden',
        }}
        onClick={() => {
          const randomMessage = messages[Math.floor(Math.random() * messages.length)];
          setMessage(randomMessage);
          setTimeout(() => setMessage(''), 3000);
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'scale(1.05)';
          e.currentTarget.style.boxShadow = '0 8px 30px rgba(88, 166, 255, 0.4)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)';
          e.currentTarget.style.boxShadow = 'none';
        }}
      >
        {/* Animated gradient background */}
        <div
          style={{
            position: 'absolute',
            top: '-50%',
            left: '-50%',
            width: '200%',
            height: '200%',
            background: 'linear-gradient(45deg, transparent, rgba(88, 166, 255, 0.1), transparent)',
            animation: 'rotate 3s linear infinite',
          }}
        />

        {/* Head */}
        <div
          style={{
            width: '60px',
            height: '60px',
            background: 'linear-gradient(135deg, #58a6ff, #a855f7)',
            borderRadius: '50%',
            position: 'relative',
            marginBottom: '8px',
            boxShadow: '0 4px 12px rgba(88, 166, 255, 0.4)',
          }}
        >
          {/* Eyes */}
          <div
            style={{
              position: 'absolute',
              top: '40%',
              left: '25%',
              width: '8px',
              height: '8px',
              background: 'white',
              borderRadius: '50%',
              animation: 'blink 3s infinite',
            }}
          />
          <div
            style={{
              position: 'absolute',
              top: '40%',
              right: '25%',
              width: '8px',
              height: '8px',
              background: 'white',
              borderRadius: '50%',
              animation: 'blink 3s infinite',
            }}
          />
          {/* Mouth */}
          <div
            style={{
              position: 'absolute',
              bottom: '20%',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '20px',
              height: '10px',
              borderBottom: '2px solid white',
              borderRadius: '0 0 10px 10px',
            }}
          />
        </div>

        {/* Body */}
        <div
          style={{
            width: '40px',
            height: '50px',
            background: 'linear-gradient(135deg, rgba(88, 166, 255, 0.6), rgba(168, 85, 247, 0.6))',
            borderRadius: '10px',
            position: 'relative',
          }}
        >
          {/* Arms */}
          <div
            style={{
              position: 'absolute',
              top: '10px',
              left: '-8px',
              width: '6px',
              height: '20px',
              background: 'linear-gradient(135deg, #58a6ff, #a855f7)',
              borderRadius: '3px',
              animation: 'wave 2s ease-in-out infinite',
              transformOrigin: 'top center',
            }}
          />
          <div
            style={{
              position: 'absolute',
              top: '10px',
              right: '-8px',
              width: '6px',
              height: '20px',
              background: 'linear-gradient(135deg, #58a6ff, #a855f7)',
              borderRadius: '3px',
              animation: 'wave 2s ease-in-out infinite',
              animationDelay: '1s',
              transformOrigin: 'top center',
            }}
          />
        </div>

        {/* Terminal Icon on Chest */}
        <div
          style={{
            position: 'absolute',
            bottom: '40px',
            fontSize: '16px',
          }}
        >
          💻
        </div>
      </div>

      {/* Close button */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          setVisible(false);
        }}
        style={{
          position: 'absolute',
          top: '-8px',
          right: '-8px',
          width: '24px',
          height: '24px',
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #ff006e, #ff8c00)',
          border: '2px solid white',
          color: 'white',
          fontSize: '12px',
          fontWeight: 'bold',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 2px 8px rgba(255, 0, 110, 0.3)',
          transition: 'all 0.2s',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'scale(1.1)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)';
        }}
      >
        ×
      </button>

      <style>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes blink {
          0%, 90%, 100% {
            transform: scaleY(1);
          }
          95% {
            transform: scaleY(0.1);
          }
        }

        @keyframes wave {
          0%, 100% {
            transform: rotate(0deg);
          }
          50% {
            transform: rotate(20deg);
          }
        }

        @keyframes rotate {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }
      `}</style>
    </div>
  );
};

export default Live2DWidget;
