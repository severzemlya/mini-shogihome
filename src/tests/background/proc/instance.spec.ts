// @vitest-environment node
import { spawn } from "node:child_process";
import { launchNewInstance } from "@/background/proc/instance.js";

vi.mock("node:child_process", () => ({
  spawn: vi.fn(() => ({ unref: vi.fn() })),
}));
vi.mock("electron", () => ({
  app: {
    isPackaged: true,
    getPath: () => "/Applications/Mini ShogiHome.app/Contents/MacOS/Mini ShogiHome",
    getAppPath: () => "/path/to/app",
  },
}));

describe("background/proc/instance", () => {
  const platform = process.platform;

  afterEach(() => {
    Object.defineProperty(process, "platform", { value: platform });
    vi.clearAllMocks();
  });

  // 実行ファイルの名前は productName ("Mini ShogiHome") になる。
  it("macOS ではアプリケーションのバンドルを開く", () => {
    Object.defineProperty(process, "platform", { value: "darwin" });
    launchNewInstance(["record.kif", "-n", "3"]);
    expect(spawn).toBeCalledTimes(1);
    expect(vi.mocked(spawn).mock.calls[0][0]).toBe("open");
    expect(vi.mocked(spawn).mock.calls[0][1]).toEqual([
      "-n",
      "/Applications/Mini ShogiHome.app",
      "--args",
      "record.kif",
      "-n",
      "3",
    ]);
  });
});
