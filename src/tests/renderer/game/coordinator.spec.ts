import { buildGameCoordinator } from "@/renderer/game/coordinator.js";
import { RecordManager } from "@/renderer/record/manager.js";
import { gameSettings10m30s } from "@/tests/mock/game.js";

describe("game/coordinator", () => {
  it("buildGameCoordinator/startPositionSFEN", async () => {
    // 平手以外の 5五将棋の局面
    const sfen = "rbs1k/3g1/4p/PGS2/K2BR b - 1";
    const coordinator = await buildGameCoordinator({
      settings: {
        ...gameSettings10m30s,
        startPosition: "sfen",
        startPositionSFEN: sfen,
      },
      currentPly: 1,
    });
    const recordManager = new RecordManager();

    const result = coordinator.next(recordManager);
    expect(result).not.toBeNull();
    expect(result).not.toBeInstanceOf(Error);
    expect(recordManager.record.usi).toBe(`position sfen ${sfen}`);
  });

  it("buildGameCoordinator/startPositionSFEN-invalid", async () => {
    await expect(
      buildGameCoordinator({
        settings: {
          ...gameSettings10m30s,
          startPosition: "sfen",
          startPositionSFEN: "invalid sfen",
        },
        currentPly: 1,
      }),
    ).rejects.toThrow("Invalid USI");
  });
});
