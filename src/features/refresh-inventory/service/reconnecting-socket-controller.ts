const WS_RECONNECT_DELAY_MS = 2_000;
const WS_RECONNECT_MAX_DELAY_MS = 16_000;
const WS_RECONNECT_MAX_ATTEMPTS = 5;
const WS_RECONNECT_EXHAUSTED_MESSAGE = "WebSocket reconnect attempts exceeded";

type ReconnectingSocketBindHandlers = {
  onClose: () => void;
};

type ReconnectingSocketControllerOptions = {
  shouldWatch: () => boolean;
  onReconnectError?: (error: unknown) => void;
};

function getReconnectDelayMs(attempt: number): number {
  const exponent = Math.max(0, attempt - 1);
  return Math.min(WS_RECONNECT_DELAY_MS * 2 ** exponent, WS_RECONNECT_MAX_DELAY_MS);
}

export class ReconnectingSocketController {
  private intentionalClose = false;
  private socketGeneration = 0;
  private reconnectAttempt = 0;
  private disconnect = () => undefined as void;
  private reconnectTimeoutId: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly options: ReconnectingSocketControllerOptions) {}

  close = (): void => {
    this.intentionalClose = true;
    this.socketGeneration += 1;
    this.reconnectAttempt = 0;
    this.clearReconnectTimeout();
    this.disconnect();
  };

  markHealthy = (): void => {
    this.reconnectAttempt = 0;
  };

  connect = (bind: (handlers: ReconnectingSocketBindHandlers) => () => void): void => {
    if (!this.options.shouldWatch()) {
      return;
    }

    this.intentionalClose = true;
    this.clearReconnectTimeout();
    this.disconnect();

    const generation = (this.socketGeneration += 1);
    this.intentionalClose = false;

    const reconnect = () => {
      this.connect(bind);
    };

    this.disconnect = bind({
      onClose: this.createOnCloseHandler(generation, reconnect),
    });
  };

  private createOnCloseHandler = (generation: number, reconnect: () => void) => {
    return () => {
      if (
        !this.options.shouldWatch() ||
        this.intentionalClose ||
        generation !== this.socketGeneration
      ) {
        return;
      }

      this.reconnectAttempt += 1;
      if (this.reconnectAttempt > WS_RECONNECT_MAX_ATTEMPTS) {
        this.options.onReconnectError?.(new Error(WS_RECONNECT_EXHAUSTED_MESSAGE));
        return;
      }

      this.clearReconnectTimeout();
      this.reconnectTimeoutId = setTimeout(() => {
        this.reconnectTimeoutId = undefined;
        if (!this.options.shouldWatch() || this.intentionalClose) {
          return;
        }
        try {
          reconnect();
        } catch (error) {
          this.options.onReconnectError?.(error);
        }
      }, getReconnectDelayMs(this.reconnectAttempt));
    };
  };

  private clearReconnectTimeout = (): void => {
    if (this.reconnectTimeoutId != null) {
      clearTimeout(this.reconnectTimeoutId);
      this.reconnectTimeoutId = undefined;
    }
  };
}
