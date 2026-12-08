import { StartPositionList } from "@/renderer/game/start_position.js";
import api, { API } from "@/renderer/ipc/api.js";
import { Mocked } from "vitest";

vi.mock("@/renderer/ipc/api.js");

const mockAPI = api as Mocked<API>;

describe("game/start_position", () => {
  it("StartPositionList", async () => {
    mockAPI.loadSFENFile.mockImplementation(async () => [
      "position startpos moves 4e4d 2a2b 3e3d",
      "position startpos moves 5d5c 1b1c 4e4d",
      "position startpos moves 3e3d 2a2b 4e4d",
      "position startpos moves 1e1d 2a2b 1d1c",
    ]);
    const list = new StartPositionList();
    expect(list.next()).toBe("position startpos");

    // no swapping / sequential / 2 games
    await expect(
      list.reset({
        filePath: "path/to/file.sfen",
        swapPlayers: false,
        order: "sequential",
        maxGames: 2,
      }),
    ).resolves.toBeUndefined();
    expect(mockAPI.loadSFENFile).toBeCalledWith("path/to/file.sfen");
    expect(list.next()).toBe("position startpos moves 4e4d 2a2b 3e3d");
    expect(list.next()).toBe("position startpos moves 5d5c 1b1c 4e4d");

    // no swapping / shuffle / 2 games
    const variations = new Set<string>();
    for (let i = 0; i < 100; i++) {
      await expect(
        list.reset({
          filePath: "path/to/file.sfen",
          swapPlayers: false,
          order: "shuffle",
          maxGames: 2,
        }),
      ).resolves.toBeUndefined();
      const first = list.next();
      const second = list.next();
      expect(first).match(/^position startpos moves /);
      expect(second).match(/^position startpos moves /);
      expect(first).not.toBe(second);
      variations.add(first);
    }
    expect(variations.size).toBe(4);

    // swapping / shuffle / 6 games
    for (let i = 0; i < 100; i++) {
      await expect(
        list.reset({
          filePath: "path/to/file.sfen",
          swapPlayers: true,
          order: "shuffle",
          maxGames: 6,
        }),
      ).resolves.toBeUndefined();
      const first = list.next();
      const second = list.next();
      const third = list.next();
      const fourth = list.next();
      const fifth = list.next();
      const sixth = list.next();
      expect(first).match(/^position startpos moves /);
      expect(third).match(/^position startpos moves /);
      expect(fifth).match(/^position startpos moves /);
      expect(second).toBe(first);
      expect(third).not.toBe(first);
      expect(fourth).toBe(third);
      expect(fifth).not.toBe(first);
      expect(fifth).not.toBe(third);
      expect(sixth).toBe(fifth);
    }

    // swapping / sequential / 4 games
    await expect(
      list.reset({
        filePath: "path/to/file.sfen",
        swapPlayers: true,
        order: "sequential",
        maxGames: 4,
      }),
    ).resolves.toBeUndefined();
    expect(list.next()).toBe("position startpos moves 4e4d 2a2b 3e3d"); // 1st position, 1st game
    expect(list.next()).toBe("position startpos moves 4e4d 2a2b 3e3d"); // 1st position, 2nd game
    expect(list.next()).toBe("position startpos moves 5d5c 1b1c 4e4d"); // 2nd position, 1st game
    expect(list.next()).toBe("position startpos moves 5d5c 1b1c 4e4d"); // 2nd position, 2nd game

    // no swapping / sequential / 6 games
    await expect(
      list.reset({
        filePath: "path/to/file.sfen",
        swapPlayers: false,
        order: "sequential",
        maxGames: 6,
      }),
    ).resolves.toBeUndefined();
    expect(list.next()).toBe("position startpos moves 4e4d 2a2b 3e3d");
    expect(list.next()).toBe("position startpos moves 5d5c 1b1c 4e4d");
    expect(list.next()).toBe("position startpos moves 3e3d 2a2b 4e4d");
    expect(list.next()).toBe("position startpos moves 1e1d 2a2b 1d1c");
    expect(list.next()).toBe("position startpos moves 4e4d 2a2b 3e3d");
    expect(list.next()).toBe("position startpos moves 5d5c 1b1c 4e4d");
  });

  it("StartPositionList/simple-sfen", async () => {
    mockAPI.loadSFENFile.mockImplementation(async () => [
      "rbs1k/3g1/4p/PGS1B/K3R w - 5",
      "rbs1k/3g1/P3p/1GS2/K2BR w - 5",
      "rbs1k/5/3gp/PGS1B/K3R b - 6",
      "1b1gk/2s1p/P4/5/1KSBR b Rg 8",
    ]);
    const list = new StartPositionList();
    expect(list.next()).toBe("position startpos");

    await expect(
      list.reset({
        filePath: "path/to/file.sfen",
        swapPlayers: false,
        order: "sequential",
        maxGames: 4,
      }),
    ).resolves.toBeUndefined();
    expect(mockAPI.loadSFENFile).toBeCalledWith("path/to/file.sfen");
    expect(list.next()).toBe("sfen rbs1k/3g1/4p/PGS1B/K3R w - 5");
    expect(list.next()).toBe("sfen rbs1k/3g1/P3p/1GS2/K2BR w - 5");
    expect(list.next()).toBe("sfen rbs1k/5/3gp/PGS1B/K3R b - 6");
    expect(list.next()).toBe("sfen 1b1gk/2s1p/P4/5/1KSBR b Rg 8");
  });

  it("StartPositionList/empty", async () => {
    mockAPI.loadSFENFile.mockResolvedValueOnce([]);
    const list = new StartPositionList();
    await expect(
      list.reset({
        filePath: "path/to/file.sfen",
        swapPlayers: false,
        order: "sequential",
        maxGames: 2,
      }),
    ).rejects.toThrow("No available positions in the list.");
  });

  it("StartPositionList/ply", async () => {
    mockAPI.loadSFENFile.mockImplementation(async () => [
      "position startpos moves 4e4d 2a2b 3e3d",
      "position startpos moves 1e1d 2a2b 1d1c",
    ]);
    const list = new StartPositionList();

    // ply=1 → goto(0) → initial position (no moves)
    await expect(
      list.reset({
        filePath: "path/to/file.sfen",
        swapPlayers: false,
        order: "sequential",
        maxGames: 2,
        ply: 1,
      }),
    ).resolves.toBeUndefined();
    expect(list.next()).toBe("position startpos");
    expect(list.next()).toBe("position startpos");

    // ply=2 → goto(1) → one move
    await expect(
      list.reset({
        filePath: "path/to/file.sfen",
        swapPlayers: false,
        order: "sequential",
        maxGames: 2,
        ply: 2,
      }),
    ).resolves.toBeUndefined();
    expect(list.next()).toBe("position startpos moves 4e4d");
    expect(list.next()).toBe("position startpos moves 1e1d");

    // ply=3 → goto(2) → two moves
    await expect(
      list.reset({
        filePath: "path/to/file.sfen",
        swapPlayers: false,
        order: "sequential",
        maxGames: 2,
        ply: 3,
      }),
    ).resolves.toBeUndefined();
    expect(list.next()).toBe("position startpos moves 4e4d 2a2b");
    expect(list.next()).toBe("position startpos moves 1e1d 2a2b");

    // ply beyond record length → clamped to full record
    await expect(
      list.reset({
        filePath: "path/to/file.sfen",
        swapPlayers: false,
        order: "sequential",
        maxGames: 2,
        ply: 100,
      }),
    ).resolves.toBeUndefined();
    expect(list.next()).toBe("position startpos moves 4e4d 2a2b 3e3d");
    expect(list.next()).toBe("position startpos moves 1e1d 2a2b 1d1c");
  });

  it("StartPositionList/invalid", async () => {
    mockAPI.loadSFENFile.mockImplementation(async () => [
      "position startpos moves 4e4d 2a2b 3e3d",
      "position startpos moves 5d5c 1b1c 4e4d",
      "invalid position",
      "position startpos moves 1e1d 2a2b 1d1c",
    ]);
    const list = new StartPositionList();
    await expect(
      list.reset({
        filePath: "path/to/file.sfen",
        swapPlayers: false,
        order: "sequential",
        maxGames: 2,
      }),
    ).resolves.toBeUndefined();
    await expect(
      list.reset({
        filePath: "path/to/file.sfen",
        swapPlayers: false,
        order: "sequential",
        maxGames: 3,
      }),
    ).rejects.toThrow("Invalid USI: invalid position");
  });

  it("StartPositionList/unparseable-moves", async () => {
    // 9x9 の指し手を含むリストは、手数を指定しなくても読み込みに失敗する。
    // (解釈できない手で打ち切られて平手の局面から対局が始まってしまうのを防ぐ)
    // tsshogi が InvalidMoveError を返す場合と、手数の比較で検出する場合のどちらでもよい。
    const list = new StartPositionList();
    for (const usi of [
      "position startpos moves 7g7f 3c3d",
      "position startpos moves 4e4d 2a2b 7g7f",
      "position sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 4e4d 6a6b",
      "startpos moves 4e4d 2a2b 3e3d 8c8d",
    ]) {
      mockAPI.loadSFENFile.mockImplementation(async () => [
        "position startpos moves 4e4d 2a2b 3e3d",
        usi,
      ]);
      await expect(
        list.reset({
          filePath: "path/to/file.sfen",
          swapPlayers: false,
          order: "sequential",
          maxGames: 2,
        }),
      ).rejects.toThrow(/^Invalid (USI|move)/);
    }
  });

  it("StartPositionList/special-moves", async () => {
    // 特殊な指し手 (それ以降は読み込まない) や末尾の空白を含んでいても不正なリストとはみなさない。
    mockAPI.loadSFENFile.mockImplementation(async () => [
      "position startpos moves 4e4d 2a2b resign",
      "position startpos moves 4e4d 2a2b 3e3d ",
      "position sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 5d5c 1b1c",
      "position startpos",
    ]);
    const list = new StartPositionList();
    await expect(
      list.reset({
        filePath: "path/to/file.sfen",
        swapPlayers: false,
        order: "sequential",
        maxGames: 4,
      }),
    ).resolves.toBeUndefined();
    expect(list.next()).toBe("position startpos moves 4e4d 2a2b resign");
    expect(list.next()).toBe("position startpos moves 4e4d 2a2b 3e3d ");
    expect(list.next()).toBe("position sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 5d5c 1b1c");
    expect(list.next()).toBe("position startpos");
  });
});
