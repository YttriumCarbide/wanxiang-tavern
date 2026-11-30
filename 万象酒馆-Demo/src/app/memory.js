/** Legacy memory summaries remain readable in records; live summary generation is retired. */
export function createMemory() {
  return {
    open() {},
    syncPanel() {},
    reset() {},
    autoSummarize() {},
    setNoticeHost() {},
    hasNotice: () => false,
    dispose() {},
  };
}
