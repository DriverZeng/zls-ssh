import { invoke } from '@tauri-apps/api/core';

export interface SshConfig {
  host: string;
  port: number;
  username: string;
  auth: AuthMethod;
  /** Optional jump host (bastion). When set, the connection is tunneled
   *  through it before reaching the target host. */
  jump?: SshConfig | null;
}

export type AuthMethod =
  | { type: 'Password'; password: string }
  | { type: 'PublicKey'; private_key_path: string; passphrase?: string };

export interface SessionInfo {
  session_id: string;
  host: string;
  port: number;
  username: string;
  connected: boolean;
}

export const sshConnect = async (config: SshConfig): Promise<string> => {
  return await invoke('ssh_connect', { config });
};

export const sshDisconnect = async (sessionId: string): Promise<void> => {
  return await invoke('ssh_disconnect', { sessionId });
};

export const terminalWrite = async (
  sessionId: string,
  data: number[]
): Promise<void> => {
  return await invoke('terminal_write', { sessionId, data });
};

export const terminalResize = async (
  sessionId: string,
  cols: number,
  rows: number
): Promise<void> => {
  return await invoke('terminal_resize', { sessionId, cols, rows });
};

export const terminalReady = async (sessionId: string): Promise<void> => {
  return await invoke('terminal_ready', { sessionId });
};

export const listSessions = async (): Promise<SessionInfo[]> => {
  return await invoke('list_sessions');
};

export const getSessionInfo = async (
  sessionId: string
): Promise<SessionInfo | null> => {
  return await invoke('get_session_info', { sessionId });
};
