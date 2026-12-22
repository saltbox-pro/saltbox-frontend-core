export function mockVirtualTableLayout() {
  const originalResizeObserver = window.ResizeObserver;
  let spies: jest.SpyInstance[] = [];

  beforeEach(() => {
    // jsdom не измеряет видимую область и строки виртуальной таблицы.
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    spies = [
      jest.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (
        this: HTMLElement
      ) {
        return this.classList.contains("fast-table-wrapper") ? 358 : 0;
      }),
      jest
        .spyOn(HTMLTableRowElement.prototype, "getBoundingClientRect")
        .mockImplementation(() => new DOMRect(0, 0, 800, 41)),
    ];
  });

  afterEach(() => {
    window.ResizeObserver = originalResizeObserver;
    for (const spy of spies) spy.mockRestore();
  });
}
