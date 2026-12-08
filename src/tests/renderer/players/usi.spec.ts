import api, { API } from "@/renderer/ipc/api.js";
import {
  onUSIBestMove,
  onUSICheckmate,
  onUSICheckmateNotImplemented,
  onUSIInfo,
  onUSINoMate,
  USIPlayer,
} from "@/renderer/players/usi.js";
import { Move, parsePV, Record } from "tsshogi";
import { testUSIEngine, testUSIEngineWithPonder } from "@/tests/mock/usi.js";
import { Mocked } from "vitest";
import { BookMoveSelectionRule } from "@/common/settings/usi.js";
import { MATE_IN_3 } from "@/tests/mock/minishogi.js";

vi.mock("@/renderer/ipc/api.js");

const mockAPI = api as Mocked<API>;

const timeStates = {
  black: {
    timeMs: 250,
    byoyomi: 30,
    increment: 0,
  },
  white: {
    timeMs: 160,
    byoyomi: 0,
    increment: 5,
  },
};

describe("usi", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it("ponderHit", async () => {
    mockAPI.usiLaunch.mockResolvedValueOnce(100);
    mockAPI.usiGo.mockResolvedValueOnce();
    mockAPI.usiGoPonder.mockResolvedValueOnce();
    mockAPI.usiPonderHit.mockResolvedValueOnce();
    mockAPI.usiQuit.mockResolvedValueOnce();
    const usi1 = "position startpos moves 4e4d 2a2b";
    const usi2 = "position startpos moves 4e4d 2a2b 3e3d";
    const usi3 = "position startpos moves 4e4d 2a2b 3e3d 1b1c";
    const record1 = Record.newByUSI(usi1) as Record;
    const record2 = Record.newByUSI(usi2) as Record;
    const record3 = Record.newByUSI(usi3) as Record;
    const player = new USIPlayer(testUSIEngineWithPonder, { timeoutSeconds: 10 });
    await player.launch();
    expect(mockAPI.usiLaunch).toBeCalledTimes(1);
    const searchHandler = {
      onMove: vi.fn(),
      onResign: vi.fn(),
      onWin: vi.fn(),
      onError: vi.fn(),
    };

    // search
    await player.startSearch(record1.position, usi1, timeStates, searchHandler);
    expect(mockAPI.usiGo).toBeCalledWith(100, usi1, timeStates);
    onUSIInfo(100, usi1, {
      depth: 32,
      nodes: 12345678,
      scoreCP: 138,
      pv: ["3e3d", "1b1c", "2e1d"],
    });
    onUSIBestMove(100, usi1, "3e3d", "1b1c");
    expect(searchHandler.onMove.mock.calls[0][0].usi).toBe("3e3d");
    expect(searchHandler.onMove.mock.calls[0][1].depth).toBe(32);
    expect(searchHandler.onMove.mock.calls[0][1].nodes).toBe(12345678);
    expect(searchHandler.onMove.mock.calls[0][1].score).toBe(138);
    expect(searchHandler.onMove.mock.calls[0][1].pv.map((m: Move) => m.usi)).toEqual([
      "1b1c",
      "2e1d",
    ]);

    // ponder
    await player.startPonder(record2.position, usi2, timeStates);
    expect(mockAPI.usiGoPonder).toBeCalled();
    onUSIInfo(100, usi3, {
      pv: ["2e1d", "2b2c", "5d5c", "5a5b"],
    });

    // startPonder を連続して呼び出すと無視される。
    await player.startPonder(record2.position, usi2, timeStates);
    expect(mockAPI.usiGoPonder).toBeCalledTimes(1);

    // search (ponderHit)
    await player.startSearch(record3.position, usi3, timeStates, searchHandler);
    expect(mockAPI.usiPonderHit).toBeCalledWith(100, timeStates);
    onUSIBestMove(100, usi3, "2e1d");
    expect(searchHandler.onMove.mock.calls[1][0].usi).toBe("2e1d");
    expect(searchHandler.onMove.mock.calls[1][1].pv.map((m: Move) => m.usi)).toEqual([
      "2b2c",
      "5d5c",
      "5a5b",
    ]);
    await player.close();
    expect(mockAPI.usiQuit).toBeCalledWith(100);
  });

  it("bookHit", async () => {
    mockAPI.usiLaunch.mockResolvedValueOnce(100);
    mockAPI.usiQuit.mockResolvedValueOnce();
    mockAPI.openBookAsNewSession.mockResolvedValueOnce(123);
    mockAPI.searchBookMoves.mockResolvedValueOnce([{ usi: "3e3d", comment: "" }]);
    mockAPI.closeBookSession.mockResolvedValueOnce();
    const usi = "position startpos moves 4e4d 2a2b";
    const record = Record.newByUSI(usi) as Record;
    const player = new USIPlayer(
      {
        ...testUSIEngine,
        extraBook: { enabled: true, filePath: "/path/to/book", onTheFly: false },
      },
      { timeoutSeconds: 10 },
    );
    await player.launch();
    expect(mockAPI.openBookAsNewSession).toBeCalledWith("/path/to/book", { forceOnTheFly: false });
    expect(mockAPI.usiLaunch).toBeCalledTimes(1);
    const searchHandler = {
      onMove: vi.fn(),
      onResign: vi.fn(),
      onWin: vi.fn(),
      onError: vi.fn(),
    };
    await player.startSearch(record.position, usi, timeStates, searchHandler);
    expect(mockAPI.searchBookMoves).toBeCalledWith(123, record.position.sfen);
    expect(searchHandler.onMove.mock.calls[0][0].usi).toBe("3e3d");
    await player.close();
    expect(mockAPI.usiQuit).toBeCalledWith(100);
    expect(mockAPI.closeBookSession).toBeCalledTimes(1);
  });

  it("bookHit/weightedByCount", async () => {
    mockAPI.usiLaunch.mockResolvedValueOnce(100);
    mockAPI.usiQuit.mockResolvedValueOnce();
    mockAPI.openBookAsNewSession.mockResolvedValueOnce(123);
    mockAPI.searchBookMoves.mockResolvedValueOnce([
      { usi: "3e3d", count: 10, comment: "" },
      { usi: "5d5c", count: 30, comment: "" },
      { usi: "2e1d", count: 60, comment: "" },
    ]);
    mockAPI.closeBookSession.mockResolvedValueOnce();
    const random = vi.spyOn(Math, "random").mockReturnValue(0.3);
    try {
      const usi = "position startpos moves 4e4d 2a2b";
      const record = Record.newByUSI(usi) as Record;
      const player = new USIPlayer(
        {
          ...testUSIEngine,
          extraBook: {
            enabled: true,
            filePath: "/path/to/book",
            onTheFly: false,
            moveSelectionRule: BookMoveSelectionRule.WEIGHTED_BY_COUNT,
          },
        },
        { timeoutSeconds: 10 },
      );
      await player.launch();
      const searchHandler = {
        onMove: vi.fn(),
        onResign: vi.fn(),
        onWin: vi.fn(),
        onError: vi.fn(),
      };
      await player.startSearch(record.position, usi, timeStates, searchHandler);
      // 重みは 10 : 30 : 60 であり、乱数値 0.3 は累積 10% ~ 40% の範囲に入るので 2 番目の手が選ばれる。
      expect(searchHandler.onMove.mock.calls[0][0].usi).toBe("5d5c");
      await player.close();
    } finally {
      random.mockRestore();
    }
  });

  it("bookHit/weightedByScore", async () => {
    const usi = "position startpos moves 4e4d 2a2b";
    const record = Record.newByUSI(usi) as Record;
    // ソフトマックス (温度 100) による重みは以下の通り。
    //   3e3d: exp((300-300)/100) = 1
    //   5d5c: score が無いので 0 (選ばれない)
    //   2e1d: exp((0-300)/100) = exp(-3) ≈ 0.0498
    // 合計 ≈ 1.0498 なので 3e3d は [0, 0.9526)、2e1d は [0.9526, 1) を占める。
    const runSelection = async (randomValue: number): Promise<string> => {
      vi.clearAllMocks();
      mockAPI.usiLaunch.mockResolvedValueOnce(100);
      mockAPI.usiQuit.mockResolvedValueOnce();
      mockAPI.openBookAsNewSession.mockResolvedValueOnce(123);
      mockAPI.searchBookMoves.mockResolvedValueOnce([
        { usi: "3e3d", score: 300, comment: "" },
        { usi: "5d5c", comment: "" }, // score が無い手は選ばれない
        { usi: "2e1d", score: 0, comment: "" },
      ]);
      mockAPI.closeBookSession.mockResolvedValueOnce();
      const random = vi.spyOn(Math, "random").mockReturnValue(randomValue);
      try {
        const player = new USIPlayer(
          {
            ...testUSIEngine,
            extraBook: {
              enabled: true,
              filePath: "/path/to/book",
              onTheFly: false,
              moveSelectionRule: BookMoveSelectionRule.WEIGHTED_BY_SCORE,
            },
          },
          { timeoutSeconds: 10 },
        );
        await player.launch();
        const searchHandler = {
          onMove: vi.fn(),
          onResign: vi.fn(),
          onWin: vi.fn(),
          onError: vi.fn(),
        };
        await player.startSearch(record.position, usi, timeStates, searchHandler);
        await player.close();
        return searchHandler.onMove.mock.calls[0][0].usi;
      } finally {
        random.mockRestore();
      }
    };
    // 乱数値 0.5 は 3e3d の範囲に入る。
    expect(await runSelection(0.5)).toBe("3e3d");
    // 乱数値 0.98 は 2e1d の範囲に入る。
    expect(await runSelection(0.98)).toBe("2e1d");
  });

  it("bookHit/weightedByScore/nonFiniteScore", async () => {
    mockAPI.usiLaunch.mockResolvedValueOnce(100);
    mockAPI.usiQuit.mockResolvedValueOnce();
    mockAPI.openBookAsNewSession.mockResolvedValueOnce(123);
    // 先頭に不正な (非有限の) 評価値を持つ手があっても、他の手の重み付けを汚染しない。
    mockAPI.searchBookMoves.mockResolvedValueOnce([
      { usi: "3e3d", score: NaN, comment: "" },
      { usi: "5d5c", score: 300, comment: "" },
      { usi: "2e1d", score: 0, comment: "" },
    ]);
    mockAPI.closeBookSession.mockResolvedValueOnce();
    // 有限な評価値は 300 : 0 なので重みは 5d5c=1, 2e1d≈0.0498、3e3d は 0。
    // 乱数値 0.5 は 5d5c の範囲に入る (汚染時は最後の 2e1d が返っていた)。
    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      const usi = "position startpos moves 4e4d 2a2b";
      const record = Record.newByUSI(usi) as Record;
      const player = new USIPlayer(
        {
          ...testUSIEngine,
          extraBook: {
            enabled: true,
            filePath: "/path/to/book",
            onTheFly: false,
            moveSelectionRule: BookMoveSelectionRule.WEIGHTED_BY_SCORE,
          },
        },
        { timeoutSeconds: 10 },
      );
      await player.launch();
      const searchHandler = {
        onMove: vi.fn(),
        onResign: vi.fn(),
        onWin: vi.fn(),
        onError: vi.fn(),
      };
      await player.startSearch(record.position, usi, timeStates, searchHandler);
      expect(searchHandler.onMove.mock.calls[0][0].usi).toBe("5d5c");
      await player.close();
    } finally {
      random.mockRestore();
    }
  });

  it("bookHit/weightedByScore/customTemperature", async () => {
    mockAPI.usiLaunch.mockResolvedValueOnce(100);
    mockAPI.usiQuit.mockResolvedValueOnce();
    mockAPI.openBookAsNewSession.mockResolvedValueOnce(123);
    mockAPI.searchBookMoves.mockResolvedValueOnce([
      { usi: "3e3d", score: 300, comment: "" },
      { usi: "2e1d", score: 0, comment: "" },
    ]);
    mockAPI.closeBookSession.mockResolvedValueOnce();
    // 温度 600 では重みは 3e3d=exp(0)=1, 2e1d=exp(-300/600)=exp(-0.5)≈0.6065。
    // 合計 ≈ 1.6065 なので 3e3d は [0, 0.6225)、2e1d は [0.6225, 1) を占める。
    // 乱数値 0.7 は 2e1d の範囲に入る (既定の温度 100 なら 3e3d が返る)。
    const random = vi.spyOn(Math, "random").mockReturnValue(0.7);
    try {
      const usi = "position startpos moves 4e4d 2a2b";
      const record = Record.newByUSI(usi) as Record;
      const player = new USIPlayer(
        {
          ...testUSIEngine,
          extraBook: {
            enabled: true,
            filePath: "/path/to/book",
            onTheFly: false,
            moveSelectionRule: BookMoveSelectionRule.WEIGHTED_BY_SCORE,
            scoreTemperature: 600,
          },
        },
        { timeoutSeconds: 10 },
      );
      await player.launch();
      const searchHandler = {
        onMove: vi.fn(),
        onResign: vi.fn(),
        onWin: vi.fn(),
        onError: vi.fn(),
      };
      await player.startSearch(record.position, usi, timeStates, searchHandler);
      expect(searchHandler.onMove.mock.calls[0][0].usi).toBe("2e1d");
      await player.close();
    } finally {
      random.mockRestore();
    }
  });

  it("bookMiss", async () => {
    mockAPI.usiLaunch.mockResolvedValueOnce(100);
    mockAPI.usiGo.mockResolvedValueOnce();
    mockAPI.usiQuit.mockResolvedValueOnce();
    mockAPI.openBookAsNewSession.mockResolvedValueOnce(123);
    mockAPI.searchBookMoves.mockResolvedValueOnce([]);
    mockAPI.closeBookSession.mockResolvedValueOnce();
    const usi = "position startpos moves 4e4d 2a2b";
    const record = Record.newByUSI(usi) as Record;
    const player = new USIPlayer(
      {
        ...testUSIEngine,
        extraBook: { enabled: true, filePath: "/path/to/book", onTheFly: false },
      },
      { timeoutSeconds: 10 },
    );
    await player.launch();
    expect(mockAPI.openBookAsNewSession).toBeCalledWith("/path/to/book", { forceOnTheFly: false });
    expect(mockAPI.usiLaunch).toBeCalledTimes(1);
    const searchHandler = {
      onMove: vi.fn(),
      onResign: vi.fn(),
      onWin: vi.fn(),
      onError: vi.fn(),
    };
    await player.startSearch(record.position, usi, timeStates, searchHandler);
    expect(mockAPI.searchBookMoves).toBeCalledWith(123, record.position.sfen);
    expect(mockAPI.usiGo).toBeCalledWith(100, usi, timeStates);
    expect(searchHandler.onMove).not.toBeCalled();
    await player.close();
    expect(mockAPI.usiQuit).toBeCalledWith(100);
    expect(mockAPI.closeBookSession).toBeCalledTimes(1);
  });

  it("bookHit/ponder", async () => {
    mockAPI.usiLaunch.mockResolvedValueOnce(100);
    mockAPI.usiGo.mockResolvedValueOnce();
    mockAPI.usiGoPonder.mockResolvedValueOnce();
    mockAPI.usiQuit.mockResolvedValueOnce();
    mockAPI.openBookAsNewSession.mockResolvedValueOnce(123);
    mockAPI.searchBookMoves.mockResolvedValueOnce([]);
    mockAPI.searchBookMoves.mockResolvedValueOnce([{ usi: "2e1d", comment: "" }]);
    mockAPI.closeBookSession.mockResolvedValueOnce();
    const usi1 = "position startpos moves 4e4d 2a2b";
    const usi2 = "position startpos moves 4e4d 2a2b 3e3d";
    const usi3 = "position startpos moves 4e4d 2a2b 3e3d 1b1c";
    const record1 = Record.newByUSI(usi1) as Record;
    const record2 = Record.newByUSI(usi2) as Record;
    const record3 = Record.newByUSI(usi3) as Record;
    const player = new USIPlayer(
      {
        ...testUSIEngineWithPonder,
        extraBook: { enabled: true, filePath: "/path/to/book", onTheFly: false },
      },
      { timeoutSeconds: 10 },
    );
    await player.launch();
    expect(mockAPI.openBookAsNewSession).toBeCalledWith("/path/to/book", { forceOnTheFly: false });
    expect(mockAPI.usiLaunch).toBeCalledTimes(1);
    const searchHandler = {
      onMove: vi.fn(),
      onResign: vi.fn(),
      onWin: vi.fn(),
      onError: vi.fn(),
    };
    await player.startSearch(record1.position, usi1, timeStates, searchHandler);
    expect(mockAPI.searchBookMoves).toBeCalledWith(123, record1.position.sfen);
    expect(mockAPI.usiGo).toBeCalledWith(100, usi1, timeStates);
    onUSIBestMove(100, usi1, "3e3d", "1b1c");
    await player.startPonder(record2.position, usi2, timeStates);
    expect(mockAPI.usiGoPonder).toBeCalled();
    await player.startSearch(record3.position, usi3, timeStates, searchHandler);
    expect(mockAPI.searchBookMoves).toBeCalledWith(123, record3.position.sfen);
    expect(searchHandler.onMove.mock.calls[1][0].usi).toBe("2e1d");
    await player.close();
    expect(mockAPI.usiQuit).toBeCalledWith(100);
    expect(mockAPI.closeBookSession).toBeCalledTimes(1);
  });

  it("illegalPonderMove", async () => {
    mockAPI.usiLaunch.mockResolvedValueOnce(100);
    mockAPI.usiGo.mockResolvedValueOnce();
    mockAPI.usiGoPonder.mockResolvedValueOnce();
    mockAPI.usiQuit.mockResolvedValueOnce();
    const usi1 = "position startpos moves 4e4d 2a2b";
    const usi2 = "position startpos moves 4e4d 2a2b 3e3d";
    const record1 = Record.newByUSI(usi1) as Record;
    const record2 = Record.newByUSI(usi2) as Record;
    const player = new USIPlayer(testUSIEngineWithPonder, { timeoutSeconds: 10 });
    await player.launch();
    const searchHandler = {
      onMove: vi.fn(),
      onResign: vi.fn(),
      onWin: vi.fn(),
      onError: vi.fn(),
    };
    await player.startSearch(record1.position, usi1, timeStates, searchHandler);
    expect(mockAPI.usiGo).toBeCalledWith(100, usi1, timeStates);
    onUSIBestMove(100, usi1, "3e3d", "4a3a");
    expect(searchHandler.onMove.mock.calls[0][0].usi).toBe("3e3d");
    await player.startPonder(record2.position, usi2, timeStates);
    expect(mockAPI.usiGoPonder).not.toBeCalled();
    await player.close();
    expect(mockAPI.usiQuit).toBeCalledWith(100);
  });

  it("checkmate", async () => {
    mockAPI.usiLaunch.mockResolvedValueOnce(100);
    mockAPI.usiGoMate.mockResolvedValueOnce();
    const usi = `position sfen ${MATE_IN_3.sfen}`;
    const record = Record.newByUSI(usi) as Record;
    const player = new USIPlayer(testUSIEngine, { timeoutSeconds: 10 });
    await player.launch();
    const handler = {
      onCheckmate: vi.fn(),
      onNotImplemented: vi.fn(),
      onTimeout: vi.fn(),
      onNoMate: vi.fn(),
      onError: vi.fn(),
    };
    await player.startMateSearch(record.position, usi, 10, handler);
    expect(mockAPI.usiGoMate).toBeCalledWith(100, usi, 10);
    onUSICheckmate(100, usi, MATE_IN_3.moves);
    expect(handler.onCheckmate).toBeCalledTimes(1);
    expect(handler.onCheckmate.mock.calls[0][0][0].usi).toBe("S*2b");
    expect(handler.onCheckmate.mock.calls[0][0][1].usi).toBe("2a1b");
    expect(handler.onCheckmate.mock.calls[0][0][2].usi).toBe("S*2a");
    expect(handler.onNotImplemented).not.toBeCalled();
    expect(handler.onTimeout).not.toBeCalled();
    expect(handler.onNoMate).not.toBeCalled();
    expect(handler.onError).not.toBeCalled();
    await player.close();
    expect(mockAPI.usiQuit).toBeCalledWith(100);
  });

  it("checkmate/notImplemented", async () => {
    mockAPI.usiLaunch.mockResolvedValueOnce(100);
    mockAPI.usiGoMate.mockResolvedValueOnce();
    const usi = `position sfen ${MATE_IN_3.sfen}`;
    const record = Record.newByUSI(usi) as Record;
    const player = new USIPlayer(testUSIEngine, { timeoutSeconds: 10 });
    await player.launch();
    const handler = {
      onCheckmate: vi.fn(),
      onNotImplemented: vi.fn(),
      onTimeout: vi.fn(),
      onNoMate: vi.fn(),
      onError: vi.fn(),
    };
    await player.startMateSearch(record.position, usi, undefined, handler);
    expect(mockAPI.usiGoMate).toBeCalledWith(100, usi, undefined);
    onUSICheckmateNotImplemented(100);
    expect(handler.onCheckmate).not.toBeCalled();
    expect(handler.onNotImplemented).toBeCalledTimes(1);
    expect(handler.onTimeout).not.toBeCalled();
    expect(handler.onNoMate).not.toBeCalled();
    expect(handler.onError).not.toBeCalled();
    await player.close();
    expect(mockAPI.usiQuit).toBeCalledWith(100);
  });

  it("checkmate/noMate", async () => {
    mockAPI.usiLaunch.mockResolvedValueOnce(100);
    mockAPI.usiGoMate.mockResolvedValueOnce();
    const usi = `position sfen ${MATE_IN_3.sfen}`;
    const record = Record.newByUSI(usi) as Record;
    const player = new USIPlayer(testUSIEngine, { timeoutSeconds: 10 });
    await player.launch();
    const handler = {
      onCheckmate: vi.fn(),
      onNotImplemented: vi.fn(),
      onTimeout: vi.fn(),
      onNoMate: vi.fn(),
      onError: vi.fn(),
    };
    await player.startMateSearch(record.position, usi, undefined, handler);
    expect(mockAPI.usiGoMate).toBeCalledWith(100, usi, undefined);
    onUSINoMate(100, usi);
    expect(handler.onCheckmate).not.toBeCalled();
    expect(handler.onNotImplemented).not.toBeCalled();
    expect(handler.onTimeout).not.toBeCalled();
    expect(handler.onNoMate).toBeCalledTimes(1);
    expect(handler.onError).not.toBeCalled();
    await player.close();
    expect(mockAPI.usiQuit).toBeCalledWith(100);
  });

  it("onUSIInfo", async () => {
    vi.useFakeTimers();
    mockAPI.usiLaunch.mockResolvedValueOnce(100);
    mockAPI.usiGo.mockResolvedValueOnce();
    const usi = "position startpos moves 4e4d 2a2b";
    const record = Record.newByUSI(usi) as Record;
    expect(parsePV(record.position, "▲３四銀△１三歩▲１四角")).toHaveLength(3);
    const onSearchInfo = vi.fn();
    const player = new USIPlayer(testUSIEngine, { timeoutSeconds: 10 }, onSearchInfo);
    await player.launch();
    const searchHandler = {
      onMove: vi.fn(),
      onResign: vi.fn(),
      onWin: vi.fn(),
      onError: vi.fn(),
    };
    await player.startSearch(record.position, usi, timeStates, searchHandler);

    // 深さ 15 の評価値と最善種
    onUSIInfo(100, usi, {
      multipv: 1,
      depth: 15,
      scoreCP: 81,
      currmove: "3e3d",
    });
    expect(onSearchInfo).not.toBeCalled();
    vi.runOnlyPendingTimers();
    expect(onSearchInfo).toBeCalledTimes(1);
    expect(onSearchInfo).lastCalledWith({
      usi,
      depth: 15,
      pv: parsePV(record.position, "▲３四銀"),
      score: 81,
    });

    // 深さ 16
    onUSIInfo(100, usi, {
      multipv: 1,
      depth: 16,
      scoreCP: 32,
      currmove: "5d5c",
      pv: ["5d5c", "1b1c", "5c5b"],
    });
    expect(onSearchInfo).toBeCalledTimes(1);
    // タイマーが作動する前に深さ 17 が来た場合はその情報で上書きされる。

    // 深さ 17 の評価値と PV
    onUSIInfo(100, usi, {
      multipv: 1,
      depth: 17,
      scoreCP: 123,
      currmove: "3e3d",
      pv: ["3e3d", "1b1c", "2e1d"],
    });
    vi.runOnlyPendingTimers();
    expect(onSearchInfo).toBeCalledTimes(2);
    expect(onSearchInfo).lastCalledWith({
      usi,
      depth: 17,
      pv: parsePV(record.position, "▲３四銀△１三歩▲１四角"),
      score: 123,
    });

    // 評価値とメッセージ
    onUSIInfo(100, usi, {
      multipv: 1,
      scoreCP: -75,
      string: "free format message",
    });
    vi.runOnlyPendingTimers();
    expect(onSearchInfo).toBeCalledTimes(3);
    expect(onSearchInfo).lastCalledWith({
      usi,
      depth: 17,
      pv: parsePV(record.position, "▲３四銀△１三歩▲１四角"),
      score: -75,
    });

    // Multi PV 第 2 位
    onUSIInfo(100, usi, {
      multipv: 2,
      depth: 17,
      scoreCP: -98,
      currmove: "5d5c",
      pv: ["5d5c", "1b1c", "5c5b"],
    });
    vi.runOnlyPendingTimers();
    expect(onSearchInfo).toBeCalledTimes(3);
    await player.close();
    expect(mockAPI.usiQuit).toBeCalledWith(100);
  });
});
