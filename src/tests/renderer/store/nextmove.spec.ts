import { ImmutablePosition, Position } from "tsshogi";
import { Mocked, MockedClass } from "vitest";
import api, { API } from "@/renderer/ipc/api.js";
import { USIPlayer } from "@/renderer/players/usi.js";
import { NextMoveGenerationManager, NextMoveQuizState } from "@/renderer/store/nextmove.js";
import {
  NextMoveGenerationSettings,
  defaultNextMoveGenerationSettings,
} from "@/common/settings/nextmove.js";
import { USIEngine } from "@/common/settings/usi.js";
import { testUSIEngine } from "@/tests/mock/usi.js";
import { USIInfoCommand } from "@/common/game/usi.js";
import {
  NextMoveCollection,
  nextMoveCollectionFormat,
  nextMoveCollectionVersion,
} from "@/common/nextmove/collection.js";

vi.mock("@/renderer/ipc/api.js");
vi.mock("@/renderer/players/usi.js");

const mockAPI = api as Mocked<API>;
const mockUSIPlayer = USIPlayer as MockedClass<typeof USIPlayer>;

const testEngineWithMultiPV: USIEngine = {
  ...testUSIEngine,
  options: {
    MultiPV: {
      name: "MultiPV",
      type: "spin",
      order: 1,
      default: 1,
      min: 1,
      max: 10,
      value: 1,
    },
  },
};

// 3手目 (▲3四銀) で先手の評価値が 600 -> -300 (勝率 73.1% -> 37.8%、下降 35.4pt) に
// 下降する棋譜。
const kif = `
先手：先手太郎
後手：後手次郎
手合割：5五将棋
   1 ４四金(45)
*#評価値=600
   2 ２二金(21)
*#評価値=600
   3 ３四銀(35)
*#評価値=-300
   4 １三歩(12)
*#評価値=-250
`;

const settings: NextMoveGenerationSettings = {
  ...defaultNextMoveGenerationSettings(),
  usi: testEngineWithMultiPV,
  sourceDirectory: "/path/to/records",
  minPly: 0,
  maxPly: 1000,
  multiPV: 2,
  maxSecondsPerPosition: 10,
  destinationFile: "/path/to/problems.json",
};

describe("store/nextmove", () => {
  describe("NextMoveGenerationManager", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.clearAllMocks();
    });

    it("generate", async () => {
      mockAPI.listRecordFiles.mockResolvedValue(["/path/to/records/a.kif"]);
      mockAPI.openRecord.mockResolvedValue(new TextEncoder().encode(kif));
      mockUSIPlayer.prototype.launch.mockResolvedValue();
      mockUSIPlayer.prototype.readyNewGame.mockResolvedValue();
      mockUSIPlayer.prototype.startResearch.mockResolvedValue();
      mockUSIPlayer.prototype.stop.mockResolvedValue();
      mockUSIPlayer.prototype.close.mockResolvedValue();
      let infoHandler: ((position: ImmutablePosition, info: USIInfoCommand) => void) | undefined;
      mockUSIPlayer.prototype.setUSIInfoCommandHandler.mockImplementation((handler) => {
        infoHandler = handler;
      });
      const onFinish = vi.fn();
      const onError = vi.fn();
      const manager = new NextMoveGenerationManager().on("finish", onFinish).on("error", onError);
      await manager.start(settings);
      expect(mockUSIPlayer.prototype.launch).toBeCalledTimes(1);
      // 定跡がヒットすると再探索されないため、定跡を無効化してエンジンを起動する。
      expect(mockUSIPlayer.mock.calls[0][0].extraBook).toBeUndefined();
      expect(infoHandler).toBeTruthy();

      // 3手目の悪手候補に対する再探索が始まる。
      await vi.advanceTimersByTimeAsync(0);
      expect(mockUSIPlayer.prototype.startResearch).toBeCalledTimes(1);
      // 出題局面 (▲4四金 △2二金 の局面)
      const position = Position.newBySFEN("rbs1k/3gp/5/PG3/K1SBR b - 3") as Position;
      // 手番 (先手) から見た評価値で MultiPV の候補を返す。
      infoHandler?.(position, { multipv: 1, depth: 20, scoreCP: 100, pv: ["5d5c", "1b1c"] });
      infoHandler?.(position, { multipv: 2, depth: 20, scoreCP: -300, pv: ["2e1d"] });
      await vi.advanceTimersByTimeAsync(10000);

      expect(onFinish).toBeCalledTimes(1);
      expect(onError).not.toBeCalled();
      expect(mockUSIPlayer.prototype.stop).toBeCalledTimes(1);
      expect(mockUSIPlayer.prototype.close).toBeCalledTimes(1);
      const collection = onFinish.mock.calls[0][0] as NextMoveCollection;
      const summary = onFinish.mock.calls[0][1];
      expect(collection.format).toBe(nextMoveCollectionFormat);
      expect(collection.version).toBe(nextMoveCollectionVersion);
      expect(collection.metadata?.engine?.name).toBe(testUSIEngine.name);
      expect(collection.metadata?.engine?.multiPV).toBe(2);
      expect(collection.problems).toHaveLength(1);
      const problem = collection.problems[0];
      // 出題局面は ▲4四金 △2二金 の局面 (手数は 1 に正規化)。
      expect(problem.sfen).toBe("rbs1k/3gp/5/PG3/K1SBR b - 1");
      expect(problem.candidates).toStrictEqual([
        {
          usi: "5d5c",
          score: 100,
          mate: undefined,
          depth: 20,
          pv: ["5d5c", "1b1c"],
          accepted: true,
        },
        { usi: "2e1d", score: -300, mate: undefined, depth: 20, pv: ["2e1d"], accepted: false },
      ]);
      expect(problem.actualMove).toStrictEqual({
        usi: "3e3d",
        score: -300,
        scoreSource: "comment",
      });
      // 出題局面に至る直前の手 (△2二金) と、その手を指す前の局面を記録する。
      expect(problem.previousMove).toStrictEqual({
        usi: "2a2b",
        sfen: "rbsgk/4p/5/PG3/K1SBR w - 1",
      });
      expect(problem.analysis).toStrictEqual({ scoreBeforeMove: 600, scoreAfterMove: -300 });
      expect(problem.source?.path).toBe("/path/to/records/a.kif");
      expect(problem.source?.ply).toBe(3);
      expect(problem.source?.blackPlayer).toBe("先手太郎");
      expect(problem.source?.whitePlayer).toBe("後手次郎");
      expect(summary).toStrictEqual({
        totalFiles: 1,
        skippedFiles: 0,
        blunderCount: 1,
        adoptedCount: 1,
        aborted: false,
      });
    });

    it("abort", async () => {
      mockAPI.listRecordFiles.mockResolvedValue(["/path/to/records/a.kif"]);
      mockAPI.openRecord.mockResolvedValue(new TextEncoder().encode(kif));
      mockUSIPlayer.prototype.launch.mockResolvedValue();
      mockUSIPlayer.prototype.readyNewGame.mockResolvedValue();
      mockUSIPlayer.prototype.startResearch.mockResolvedValue();
      mockUSIPlayer.prototype.close.mockResolvedValue();
      const onFinish = vi.fn();
      const manager = new NextMoveGenerationManager().on("finish", onFinish);
      await manager.start(settings);
      await vi.advanceTimersByTimeAsync(0);
      expect(mockUSIPlayer.prototype.startResearch).toBeCalledTimes(1);
      manager.stop();
      await vi.advanceTimersByTimeAsync(0);
      expect(onFinish).toBeCalledTimes(1);
      const summary = onFinish.mock.calls[0][1];
      expect(summary.aborted).toBe(true);
      expect(mockUSIPlayer.prototype.close).toBeCalledTimes(1);
    });
  });

  describe("NextMoveQuizState", () => {
    const collection: NextMoveCollection = {
      format: nextMoveCollectionFormat,
      version: nextMoveCollectionVersion,
      problems: [
        {
          sfen: "rbsgk/4p/5/P4/KGSBR b - 1",
          candidates: [
            { usi: "4e4d", score: 50, accepted: true },
            { usi: "3e3d", score: 40, accepted: true },
            { usi: "2e1d", score: -50, accepted: false },
          ],
          actualMove: { usi: "5d5c", score: -100 },
        },
        {
          sfen: "rbsgk/4p/5/P1S2/KG1BR w - 1",
          candidates: [{ usi: "1b1c", score: -20, accepted: true }],
          actualMove: { usi: "2a2b", score: 100 },
          previousMove: {
            usi: "3e3d",
            sfen: "rbsgk/4p/5/P4/KGSBR b - 1",
          },
        },
      ],
    };

    const createMove = (state: NextMoveQuizState, usi: string) => {
      const position = state.position as ImmutablePosition;
      const move = position.createMoveByUSI(usi);
      if (!move) {
        throw new Error(`invalid move: ${usi}`);
      }
      return move;
    };

    it("answer/best", () => {
      const state = new NextMoveQuizState();
      state.open(collection, "/path/to/problems.json", false);
      expect(state.isActive).toBe(true);
      expect(state.problemCount).toBe(2);
      expect(state.problemNumber).toBe(1);
      expect(state.done).toBe(false);
      expect(state.displayPosition?.sfen).toBe(collection.problems[0].sfen);
      expect(state.answer(createMove(state, "4e4d"))).toBe("best");
      expect(state.done).toBe(true);
      expect(state.answeredCount).toBe(1);
      expect(state.correctCount).toBe(1);
      // 指した手が盤面に反映される。
      expect(state.playedMove?.usi).toBe("4e4d");
      expect(state.displayPosition?.sfen).toBe("rbsgk/4p/5/PG3/K1SBR w - 1");
    });

    it("answer/accepted", () => {
      const state = new NextMoveQuizState();
      state.open(collection, "/path/to/problems.json", false);
      expect(state.answer(createMove(state, "3e3d"))).toBe("accepted");
      expect(state.done).toBe(true);
      expect(state.correctCount).toBe(1);
    });

    it("answer/incorrect-and-retry", () => {
      const state = new NextMoveQuizState();
      state.open(collection, "/path/to/problems.json", false);
      // 実戦の手は不正解として扱う。指した手は盤面に反映される。
      expect(state.answer(createMove(state, "5d5c"))).toBe("actual");
      expect(state.done).toBe(false);
      expect(state.playedMove?.usi).toBe("5d5c");
      expect(state.displayPosition?.sfen).not.toBe(collection.problems[0].sfen);
      // 再挑戦するまでは解答を受け付けない。
      expect(state.answer(createMove(state, "4e4d"))).toBeUndefined();
      // 再挑戦すると出題局面に戻る。
      state.retry();
      expect(state.playedMove).toBeUndefined();
      expect(state.displayPosition?.sfen).toBe(collection.problems[0].sfen);
      // 正解として扱われない候補手も不正解。
      expect(state.answer(createMove(state, "2e1d"))).toBe("incorrect");
      expect(state.done).toBe(false);
      state.retry();
      // 再挑戦で正解しても最初の解答が不正解なら正解数は増えない。
      expect(state.answer(createMove(state, "4e4d"))).toBe("best");
      expect(state.done).toBe(true);
      expect(state.answeredCount).toBe(1);
      expect(state.correctCount).toBe(0);
    });

    it("reveal", () => {
      const state = new NextMoveQuizState();
      state.open(collection, "/path/to/problems.json", false);
      state.reveal();
      expect(state.done).toBe(true);
      expect(state.answeredCount).toBe(1);
      expect(state.correctCount).toBe(0);
      // 解答済みの問題は再解答できない。
      expect(state.answer(createMove(state, "4e4d"))).toBeUndefined();
    });

    it("reveal/afterIncorrectAnswer", () => {
      const state = new NextMoveQuizState();
      state.open(collection, "/path/to/problems.json", false);
      expect(state.answer(createMove(state, "5d5c"))).toBe("actual");
      // 再挑戦しない場合は出題局面に戻して答えを表示する。
      state.reveal();
      expect(state.done).toBe(true);
      expect(state.playedMove).toBeUndefined();
      expect(state.displayPosition?.sfen).toBe(collection.problems[0].sfen);
      expect(state.answeredCount).toBe(1);
      expect(state.correctCount).toBe(0);
    });

    it("navigation", () => {
      const state = new NextMoveQuizState();
      state.open(collection, "/path/to/problems.json", false);
      expect(state.hasPrevious).toBe(false);
      expect(state.hasNext).toBe(true);
      // previousMove のない問題では直前の指し手は取得できない。
      expect(state.previousMove).toBeUndefined();
      state.goNext();
      expect(state.problemNumber).toBe(2);
      expect(state.hasNext).toBe(false);
      expect(state.position?.sfen).toBe(collection.problems[1].sfen);
      // previousMove から直前の指し手 (Move) を復元する。
      expect(state.previousMove?.usi).toBe("3e3d");
      state.goPrevious();
      expect(state.problemNumber).toBe(1);
    });

    it("choices", () => {
      const state = new NextMoveQuizState();
      state.open(collection, "/path/to/problems.json", false);
      // 選択肢は既定で非表示。
      expect(state.showChoices).toBe(false);
      state.setShowChoices(true);
      expect(state.showChoices).toBe(true);
      // 最善手・実戦の手・不正解の候補手・最善手以外の正解手の 4 択。
      expect([...state.choices].map((choice) => choice.usi).sort()).toEqual([
        "2e1d",
        "3e3d",
        "4e4d",
        "5d5c",
      ]);
      expect(state.choices.filter((choice) => choice.correct)).toHaveLength(2);
      // 出題順を切り替えても選択肢の表示状態は維持される。
      state.setShuffled(true);
      expect(state.showChoices).toBe(true);
      // 問題を移動すると選択肢も切り替わる。
      state.setShuffled(false);
      state.goNext();
      expect([...state.choices].map((choice) => choice.usi).sort()).toEqual(["1b1c", "2a2b"]);
      // 選択肢は盤上で指すのと同じように解答できる。
      expect(state.answer(createMove(state, "1b1c"))).toBe("best");
      // 別の問題集を開くと選択肢の表示状態は初期化される。
      state.open(collection, "/path/to/problems.json", false);
      expect(state.showChoices).toBe(false);
    });

    it("hide-and-resume", () => {
      const state = new NextMoveQuizState();
      state.open(collection, "/path/to/problems.json", false);
      expect(state.isActive).toBe(true);
      expect(state.visible).toBe(true);
      state.answer(createMove(state, "4e4d"));
      state.goNext();
      // 閉じてもセッション (成績・現在位置) は保持される。
      state.hide();
      expect(state.visible).toBe(false);
      expect(state.isActive).toBe(true);
      state.resume();
      expect(state.visible).toBe(true);
      expect(state.problemNumber).toBe(2);
      expect(state.correctCount).toBe(1);
      // 別の問題集を開くとセッションは初期化される。
      state.open(collection, "/path/to/problems.json", false);
      expect(state.problemNumber).toBe(1);
      expect(state.correctCount).toBe(0);
    });
  });
});
