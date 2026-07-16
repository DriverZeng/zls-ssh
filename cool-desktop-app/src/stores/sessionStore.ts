import { create } from 'zustand';
import type { SessionInfo } from '../utils/ssh';

interface SessionState {
  sessions: SessionInfo[];
  activeSessionId: string | null;
  addSession: (session: SessionInfo) => void;
  removeSession: (sessionId: string) => void;
  updateSession: (sessionId: string, updates: Partial<SessionInfo>) => void;
  setActiveSession: (sessionId: string | null) => void;
  clearSessions: () => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  sessions: [],
  activeSessionId: null,

  addSession: (session: SessionInfo) =>
    set((state) => ({
      sessions: [...state.sessions, session],
    })),

  removeSession: (sessionId: string) =>
    set((state) => ({
      sessions: state.sessions.filter((s) => s.session_id !== sessionId),
      activeSessionId:
        state.activeSessionId === sessionId ? null : state.activeSessionId,
    })),

  updateSession: (sessionId: string, updates: Partial<SessionInfo>) =>
    set((state) => ({
      sessions: state.sessions.map((s) =>
        s.session_id === sessionId ? { ...s, ...updates } : s
      ),
    })),

  setActiveSession: (sessionId: string | null) =>
    set({ activeSessionId: sessionId }),

  clearSessions: () =>
    set({ sessions: [], activeSessionId: null }),
}));
