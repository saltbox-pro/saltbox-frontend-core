import { connectExecutionSocket } from "./connect-execution-socket";

const mockConnect = jest.fn();
const mockDisconnect = jest.fn();
jest.mock("@saltbox/saltbox-frontend-common", () => ({
  WebSocketService: class {
    connect = mockConnect;
    disconnect = mockDisconnect;
  },
}));

it("refreshes only after reconnection, uses the current token and cancels pending retries", () => {
  jest.useFakeTimers();
  try {
    const reload = jest.fn();
    const token = jest.fn().mockReturnValueOnce("initial").mockReturnValue("current");
    const dispose = connectExecutionSocket("/policies/P", token, jest.fn(), reload);
    const first = mockConnect.mock.calls[0][2];
    first.onOpen();
    expect(reload).not.toHaveBeenCalled();
    first.onClose();
    jest.advanceTimersByTime(1000);
    expect(mockConnect).toHaveBeenLastCalledWith("/policies/P", "current", expect.anything());
    const second = mockConnect.mock.calls[1][2];
    second.onOpen();
    expect(reload).toHaveBeenCalledTimes(1);
    second.onClose();
    dispose();
    jest.runAllTimers();
    expect(mockDisconnect).toHaveBeenCalledWith({ notify: false });
    expect(mockConnect).toHaveBeenCalledTimes(2);
  } finally {
    jest.useRealTimers();
  }
});
