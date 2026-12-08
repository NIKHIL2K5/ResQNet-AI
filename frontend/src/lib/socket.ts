import { io, Socket } from 'socket.io-client';
import { QueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../store/authStore';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

let socket: Socket | null = null;

export function connectSocket(queryClient: QueryClient, onEvent?: (eventName: string, payload: unknown) => void): Socket | null {
  const token = useAuthStore.getState().accessToken;
  if (!token) return null;

  if (socket?.connected) return socket;

  socket = io(SOCKET_URL, {
    auth: { token },
    withCredentials: true,
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
  });

  const eventsToInvalidate: Record<string, string[][]> = {
    'incident.created': [['incidents'], ['dashboard']],
    'incident.updated': [['incidents'], ['dashboard']],
    'assessment.completed': [['incidents'], ['assessments'], ['dashboard']],
    'agent.started': [['workflows'], ['dashboard']],
    'agent.completed': [['workflows'], ['dashboard']],
    'agent.failed': [['workflows'], ['dashboard']],
    'workflow.updated': [['workflows'], ['dashboard']],
    'plan.generated': [['relief-plans'], ['approvals'], ['dashboard']],
    'approval.required': [['approvals'], ['notifications'], ['dashboard']],
    'approval.completed': [['approvals'], ['relief-plans'], ['relief-orders'], ['deliveries'], ['resources'], ['dashboard']],
    'inventory.updated': [['resources'], ['warehouses'], ['dashboard']],
    'vehicle.location.updated': [['fleet'], ['deliveries']],
    'delivery.created': [['deliveries'], ['relief-orders'], ['dashboard']],
    'delivery.updated': [['deliveries'], ['fleet'], ['dashboard']],
    'delivery.completed': [['deliveries'], ['relief-orders'], ['resources'], ['fleet'], ['dashboard']],
    'notification.created': [['notifications']],
  };

  Object.entries(eventsToInvalidate).forEach(([eventName, keys]) => {
    socket?.on(eventName, (envelope) => {
      keys.forEach((key) => queryClient.invalidateQueries({ queryKey: key }));
      onEvent?.(eventName, envelope);
    });
  });

  socket.on('connect', () => {
    socket?.emit('resync:request');
  });

  return socket;
}

export function disconnectSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export function getSocket(): Socket | null {
  return socket;
}
