import { type WebSocketMessage, WebSocketService } from "@saltbox/saltbox-frontend-common";

export function connectExecutionSocket<T>(
  url: string,
  getAccessToken: () => string | null,
  onMessage: (messages: WebSocketMessage<T>[]) => void,
  onReconnect: () => void
) {
  const socket = new WebSocketService<T>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let delay = 1000;

  const connect = () => {
    socket.connect(url, getAccessToken(), {
      onMessage,
      onOpen: () => {
        if (timer !== undefined) onReconnect();
        delay = 1000;
      },
      onClose: () => {
        timer = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 30000);
      },
    });
  };
  connect();
  return () => {
    clearTimeout(timer);
    socket.disconnect({ notify: false });
  };
}
