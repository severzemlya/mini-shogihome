import api, { API } from "@/renderer/ipc/api.js";
import { exportKI2, ImmutablePosition, InitialPositionSFEN, Move, Position } from "tsshogi";
import { createStore } from "@/renderer/store/index.js";
import { RecordCustomData } from "@/common/record/types.js";
import * as audio from "@/renderer/devices/audio.js";
import { gameSettings10m30s } from "@/tests/mock/game.js";
import { GameManager } from "@/renderer/game/game.js";
import { AppState, ResearchState } from "@/common/control/state.js";
import { AnalysisManager } from "@/renderer/store/analysis.js";
import { BatchAnalysisManager } from "@/renderer/store/batch_analysis.js";
import { analysisSettings } from "@/tests/mock/analysis.js";
import { BatchAnalysisSettings } from "@/common/settings/batch_analysis.js";
import { USIPlayer } from "@/renderer/players/usi.js";
import { researchSettings } from "@/tests/mock/research.js";
import {
  csaGameSettings,
  emptyCSAGameSettingsHistory,
  singleCSAGameSettingsHistory,
} from "@/tests/mock/csa.js";
import { CSAGameManager } from "@/renderer/game/csa.js";
import { convert } from "encoding-japanese";
import fs from "node:fs";
import { Mocked, MockedClass } from "vitest";
import { useAppSettings } from "@/renderer/store/settings.js";
import { defaultAppSettings } from "@/common/settings/app.js";
import { useMessageStore } from "@/renderer/store/message.js";
import { useBusyState } from "@/renderer/store/busy.js";
import { useErrorStore } from "@/renderer/store/error.js";
import { useConfirmationStore } from "@/renderer/store/confirm.js";
import { RecordFileFormat } from "@/common/file/record.js";
import { mateSearchSettings } from "@/tests/mock/mate.js";
import { MateSearchManager } from "@/renderer/store/mate.js";

vi.mock("@/renderer/devices/audio.js");
vi.mock("@/renderer/ipc/api.js");
vi.mock("@/renderer/game/game.js");
vi.mock("@/renderer/game/csa.js");
vi.mock("@/renderer/players/usi.js");
vi.mock("@/renderer/store/analysis.js");
vi.mock("@/renderer/store/batch_analysis.js");
vi.mock("@/renderer/store/mate.js");

const mockAudio = audio as Mocked<typeof audio>;
const mockAPI = api as Mocked<API>;
const mockGameManager = GameManager as MockedClass<typeof GameManager>;
const mockCSAGameManager = CSAGameManager as MockedClass<typeof CSAGameManager>;
const mockUSIPlayer = USIPlayer as MockedClass<typeof USIPlayer>;
const mockAnalysisManager = AnalysisManager as MockedClass<typeof AnalysisManager>;
const mockBatchAnalysisManager = BatchAnalysisManager as MockedClass<typeof BatchAnalysisManager>;
const mockMateSearchManager = MateSearchManager as MockedClass<typeof MateSearchManager>;

// 5五将棋の棋譜 (src/tests/mock/minishogi.ts の LINE1)
const sampleKIF = `
手合割：5五将棋
手数----指手---------消費時間--
   1 ４四金(45)   ( 0:00/00:00:00)
*通常コメント
   2 ２二金(21)   ( 0:00/00:00:00)
*#評価値=108
   3 ３四銀(35)   ( 0:00/00:00:00)
   4 １三歩(12)   ( 0:00/00:00:00)
   5 １四角(25)   ( 0:00/00:00:00)
   6 ２三金(22)   ( 0:00/00:00:00)
   7 ５三歩(54)   ( 0:00/00:00:00)
   8 ５二飛(51)   ( 0:00/00:00:00)
   9 ４三金(44)   ( 0:00/00:00:00)
  10 ３二角(41)   ( 0:00/00:00:00)
`;

// 5五将棋の棋譜 (初期局面からも sampleKIF の4手目の局面からも指せる3手)
const sampleKIF2 = `
手合割：5五将棋
手数----指手---------消費時間--
   1 ５三歩(54)   ( 0:00/00:00:00)
   2 ３二角(41)   ( 0:00/00:00:00)
   3 ５二歩(53)   ( 0:00/00:00:00)
`;

// 3手詰め (src/tests/mock/minishogi.ts の MATE_IN_3)
const sampleCSA = `V2.2
P1 *  *  * -OU * 
P2 *  *  *  *  * 
P3 *  * +KI *  * 
P4 *  *  *  *  * 
P5+OU *  *  *  * 
P+00GI00GI
P-00AL
+
+0022GI,T0
'読み飛ばすコメント
'*初手へのコメント
'** 30003 2a1b
-2112OU,T0
'** 30002
+0021GI,T0
'** 30001
%TSUMI,T0
`;

const sampleEncodingKIF = `手合割：5五将棋
手数----指手---------消費時間--
   1 ４四金(45)   ( 0:00/00:00:00)
   2 ２二金(21)   ( 0:00/00:00:00)
**評価値=80
*
*#評価値=-60
   3 ３四銀(35)   ( 0:00/00:00:00)
**詰み=先手勝ち
*
*#詰み=後手勝ち
   4 １三歩(12)   ( 0:00/00:00:00)
**詰み=先手勝ち:15手
*
*#詰み=後手勝ち:8手
`;

const sampleBranchKIF = `
手合割：5五将棋
手数----指手---------消費時間--
1 ４四金(45) ( 0:00/0:00:00)
2 ２二金(21) ( 0:00/0:00:00)
3 ３四銀(35) ( 0:00/0:00:00)
4 １三歩(12) ( 0:00/0:00:00)
5 １四角(25) ( 0:00/0:00:00)
6 ２三金(22) ( 0:00/0:00:00)
7 ５三歩(54) ( 0:00/0:00:00)+
8 ５二飛(51) ( 0:00/0:00:00)
9 中断 ( 0:00/0:00:00)

変化：7手
7 ４三金(44) ( 0:00/0:00:00)
`;

describe("store/index", () => {
  beforeEach(() => {
    mockGameManager.prototype.on.mockReturnThis();
    mockCSAGameManager.prototype.on.mockReturnThis();
    mockAnalysisManager.prototype.on.mockReturnThis();
    mockBatchAnalysisManager.prototype.on.mockReturnThis();
    mockMateSearchManager.prototype.on.mockReturnThis();
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.clearAllMocks();
    while (useMessageStore().hasMessage) {
      useMessageStore().dequeue();
    }
    useErrorStore().clear();
    await useAppSettings().updateAppSettings(defaultAppSettings());
  });

  it("updateUSIInfo", () => {
    vi.useFakeTimers();
    const usi = "position startpos moves 4e4d";
    const position = Position.newBySFEN("rbsgk/4p/5/PG3/K1SBR w - 2") as ImmutablePosition;
    const store = createStore();
    store.pasteRecord(usi);
    store.updateUSIInfo(101, position, "Engine A", {
      depth: 8,
      scoreCP: 138,
      pv: ["2a2b", "3e3d", "foo", "bar"],
    });
    vi.runOnlyPendingTimers();
    expect(store.usiMonitors).toHaveLength(1);
    expect(store.usiMonitors[0].sfen).toBe("rbsgk/4p/5/PG3/K1SBR w - 1");
    expect(store.usiMonitors[0].infoList.length).toBe(1);
    expect(store.usiMonitors[0].infoList[0].depth).toBe(8);
    expect(store.usiMonitors[0].infoList[0].score).toBe(138);
    expect(store.usiMonitors[0].infoList[0].pv).toEqual(["2a2b", "3e3d", "foo", "bar"]);
    expect(store.usiMonitors[0].infoList[0].text).toBe("☖２二金☗３四銀 foo bar");
    store.updateUSIInfo(101, position, "Engine A", {
      depth: 10,
      scoreCP: 213,
    });
    store.updateUSIInfo(
      102,
      position,
      "Engine B",
      { depth: 9, scoreCP: -89 },
      position.createMoveByUSI("2a2b") as Move,
    );
    vi.runOnlyPendingTimers();
    expect(store.usiMonitors).toHaveLength(2);
    expect(store.usiMonitors[0].infoList).toHaveLength(2);
    expect(store.usiMonitors[0].infoList[0].depth).toBe(10);
    expect(store.usiMonitors[0].infoList[0].score).toBe(213);
    expect(store.usiMonitors[0].latestInfo).toHaveLength(1);
    expect(store.usiMonitors[0].latestInfo[0].score).toBe(213);
    expect(store.usiMonitors[0].ponderMove).toBeUndefined();
    expect(store.usiMonitors[1].infoList).toHaveLength(1);
    expect(store.usiMonitors[1].infoList[0].depth).toBe(9);
    expect(store.usiMonitors[1].infoList[0].score).toBe(-89);
    expect(store.usiMonitors[1].latestInfo).toHaveLength(1);
    expect(store.usiMonitors[1].latestInfo[0].score).toBe(-89);
    expect(store.usiMonitors[1].ponderMove).toBe("☖２二金");
  });

  it("updateUSIInfo with multipv", () => {
    vi.useFakeTimers();
    const usi = "position startpos moves 4e4d";
    const position = Position.newBySFEN("rbsgk/4p/5/PG3/K1SBR w - 2") as ImmutablePosition;
    const store = createStore();
    store.pasteRecord(usi);

    store.updateUSIInfo(101, position, "Engine A", {
      depth: 11,
      scoreCP: 198,
      multipv: 1,
      pv: ["2a2b", "3e3d"],
    });
    store.updateUSIInfo(101, position, "Engine A", {
      depth: 11,
      scoreCP: 170,
      multipv: 2,
      pv: ["1b1c", "3e3d"],
    });
    store.updateUSIInfo(101, position, "Engine A", {
      depth: 11,
      scoreCP: 169,
      multipv: 3,
      pv: ["5a5b", "3e3d"],
    });
    vi.runOnlyPendingTimers();
    expect(store.usiMonitors[0].latestInfo).toHaveLength(3);
    expect(store.usiMonitors[0].latestInfo[0].score).toBe(198);
    expect(store.usiMonitors[0].latestInfo[1].score).toBe(170);
    expect(store.usiMonitors[0].latestInfo[2].score).toBe(169);

    store.updateUSIInfo(101, position, "Engine A", {
      depth: 12,
      scoreCP: 187,
      multipv: 1,
      pv: ["2a2b", "3e3d"],
    });
    store.updateUSIInfo(101, position, "Engine A", {
      depth: 12,
      scoreCP: 181,
      multipv: 2,
      pv: ["1b1c", "3e3d"],
    });
    vi.runOnlyPendingTimers();
    expect(store.usiMonitors[0].latestInfo).toHaveLength(3);
    expect(store.usiMonitors[0].latestInfo[0].score).toBe(187);
    expect(store.usiMonitors[0].latestInfo[1].score).toBe(181);
    expect(store.usiMonitors[0].latestInfo[2].score).toBe(169); // 3rd move is not updated

    store.updateUSIInfo(101, position, "Engine A", {
      depth: 13,
      scoreCP: 210,
      multipv: 1,
      pv: ["2a2b", "3e3d"],
    });
    store.updateUSIInfo(101, position, "Engine A", {
      depth: 13,
      scoreCP: 152,
      multipv: 2,
      pv: ["1b1c", "3e3d"],
    });
    vi.runOnlyPendingTimers();
    // 3rd move is ignored because it is not updated in the two previous infoList
    expect(store.usiMonitors[0].latestInfo).toHaveLength(2);
    expect(store.usiMonitors[0].latestInfo[0].score).toBe(210);
    expect(store.usiMonitors[0].latestInfo[1].score).toBe(152);

    store.updateUSIInfo(101, position, "Engine A", {
      depth: 13,
      scoreCP: 231,
      multipv: 1,
      pv: ["1b1c", "3e3d"],
    });
    vi.runOnlyPendingTimers();
    // 1b1c is promoted to the best move
    expect(store.usiMonitors[0].latestInfo).toHaveLength(1);
    expect(store.usiMonitors[0].latestInfo[0].score).toBe(231);
  });

  it("endUSIInfoIteration", () => {
    vi.useFakeTimers();
    const usi = "position startpos moves 4e4d";
    const position = Position.newBySFEN("rbsgk/4p/5/PG3/K1SBR w - 2") as ImmutablePosition;
    const store = createStore();
    store.pasteRecord(usi);

    store.updateUSIInfo(101, position, "Engine A", { depth: 8, scoreCP: 65, pv: ["2a2b"] });
    store.updateUSIInfo(102, position, "Engine B", { depth: 6, scoreCP: -20, pv: ["1b1c"] });
    vi.runOnlyPendingTimers();

    store.updateUSIInfo(101, position, "Engine A", { depth: 11, scoreCP: 198, pv: ["2a2b"] });
    store.updateUSIInfo(102, position, "Engine B", { depth: 9, scoreCP: -89, pv: ["1b1c"] });
    store.endUSIIteration(101);
    vi.runOnlyPendingTimers();
    expect(store.usiMonitors).toHaveLength(2);
    expect(store.usiMonitors[0].infoList).toHaveLength(2);
    expect(store.usiMonitors[0].refreshOnNextUpdate).toBeTruthy();
    expect(store.usiMonitors[1].infoList).toHaveLength(2);
    expect(store.usiMonitors[1].refreshOnNextUpdate).toBeFalsy();

    store.updateUSIInfo(101, position, "Engine A", { depth: 12, scoreCP: 72, pv: ["5a5b"] });
    store.updateUSIInfo(102, position, "Engine B", { depth: 10, scoreCP: 32, pv: ["5a5b"] });
    vi.runOnlyPendingTimers();
    expect(store.usiMonitors).toHaveLength(2);
    expect(store.usiMonitors[0].infoList).toHaveLength(1);
    expect(store.usiMonitors[0].refreshOnNextUpdate).toBeFalsy();
    expect(store.usiMonitors[1].infoList).toHaveLength(3);
    expect(store.usiMonitors[1].refreshOnNextUpdate).toBeFalsy();
  });

  it("candidates", async () => {
    vi.useFakeTimers();
    const usi = "position startpos moves 4e4d";
    const position = Position.newBySFEN("rbsgk/4p/5/PG3/K1SBR w - 2") as ImmutablePosition;
    const store = createStore();
    store.pasteRecord(usi);
    expect(store.candidates).toHaveLength(0);

    store.updateUSIInfo(101, position, "Engine A", {
      multipv: 1,
      scoreCP: 83,
      pv: ["2a2b", "3e3d"],
    });
    store.updateUSIInfo(101, position, "Engine A", {
      multipv: 2,
      scoreCP: 0,
      pv: ["4a3b", "3e3d"],
    });
    store.updateUSIInfo(101, position, "Engine A", {
      multipv: 3,
      scoreCP: -5,
      pv: ["1b1c", "3e3d"],
    });
    store.updateUSIInfo(101, position, "Engine A", {
      multipv: 4,
      scoreCP: -21,
      pv: ["5a5b", "3e3d"],
    });
    store.updateUSIInfo(102, position, "Engine B", {
      scoreCP: -5,
      pv: ["3a3b", "5d5c"],
    });
    store.updateUSIInfo(103, position, "Engine C", {
      multipv: 1,
      scoreMate: 3,
      pv: ["1b1c", "2e1d"],
    });
    store.updateUSIInfo(103, position, "Engine C", {
      multipv: 2,
      scoreCP: 150,
      pv: ["1a2b", "2e1d"],
    });
    store.updateUSIInfo(103, position, "Engine C", {
      multipv: 3,
      scoreMate: -5,
      pv: ["2a3b", "2e1d"],
    });
    store.updateUSIInfo(
      104,
      position,
      "Engine D",
      { scoreCP: 7, pv: ["5a5b", "3e3d"] },
      position.createMoveByUSI("2a2b") as Move,
    );
    vi.runOnlyPendingTimers();

    await useAppSettings().updateAppSettings({ maxArrowsPerEngine: 3 });
    expect(store.candidates).toHaveLength(4);
    expect(store.candidates[0].move.usi).toBe("2a2b");
    expect(store.candidates[1].move.usi).toBe("4a3b");
    expect(store.candidates[2].move.usi).toBe("1b1c");
    expect(store.candidates[3].move.usi).toBe("3a3b");

    await useAppSettings().updateAppSettings({ maxArrowsPerEngine: 1 });
    expect(store.candidates).toHaveLength(3);
    expect(store.candidates[0].move.usi).toBe("2a2b");
    expect(store.candidates[1].move.usi).toBe("3a3b");
    expect(store.candidates[2].move.usi).toBe("1b1c");

    await useAppSettings().updateAppSettings({ maxArrowsPerEngine: 0 });
    expect(store.candidates).toHaveLength(0);
  });

  it("startGame/success", async () => {
    mockAPI.saveGameSettings.mockResolvedValue();
    mockGameManager.prototype.startLinear.mockResolvedValue();
    const store = createStore();
    store.showGameDialog();
    store.startGame(gameSettings10m30s);
    expect(useBusyState().isBusy).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.appState).toBe(AppState.GAME);
    expect(mockAPI.saveGameSettings).toBeCalledTimes(1);
    expect(mockAPI.saveGameSettings.mock.calls[0][0]).toBe(gameSettings10m30s);
    expect(mockGameManager.prototype.startLinear).toBeCalledTimes(1);
    expect(mockGameManager.prototype.startLinear.mock.calls[0][0]).toBe(gameSettings10m30s);
  });

  it("startGame/invalidState", () => {
    const store = createStore();
    store.showAnalysisDialog();
    store.startGame(gameSettings10m30s);
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.appState).toBe(AppState.ANALYSIS_DIALOG);
  });

  it("loginCSAGame/success", async () => {
    mockAPI.loadCSAGameSettingsHistory.mockResolvedValue(emptyCSAGameSettingsHistory);
    mockAPI.saveCSAGameSettingsHistory.mockResolvedValue();
    mockCSAGameManager.prototype.login.mockResolvedValue();
    const store = createStore();
    store.showCSAGameDialog();
    store.loginCSAGame(csaGameSettings, { saveHistory: true });
    expect(useBusyState().isBusy).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.appState).toBe(AppState.CSA_GAME);
    expect(mockAPI.loadCSAGameSettingsHistory).toBeCalledTimes(1);
    expect(mockAPI.saveCSAGameSettingsHistory).toBeCalledTimes(1);
    expect(mockAPI.saveCSAGameSettingsHistory.mock.calls[0][0]).toStrictEqual(
      singleCSAGameSettingsHistory,
    );
    expect(mockCSAGameManager.prototype.login).toBeCalledTimes(1);
    expect(mockCSAGameManager.prototype.login.mock.calls[0][0]).toBe(csaGameSettings);
  });

  it("loginCSAGame/doNotSaveHistory", async () => {
    mockAPI.loadCSAGameSettingsHistory.mockResolvedValue(emptyCSAGameSettingsHistory);
    mockAPI.saveCSAGameSettingsHistory.mockResolvedValue();
    mockCSAGameManager.prototype.login.mockResolvedValue();
    const store = createStore();
    store.showCSAGameDialog();
    store.loginCSAGame(csaGameSettings, { saveHistory: false });
    expect(useBusyState().isBusy).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.appState).toBe(AppState.CSA_GAME);
    expect(mockAPI.loadCSAGameSettingsHistory).toBeCalledTimes(0);
    expect(mockAPI.saveCSAGameSettingsHistory).toBeCalledTimes(0);
    expect(mockCSAGameManager.prototype.login).toBeCalledTimes(1);
    expect(mockCSAGameManager.prototype.login.mock.calls[0][0]).toBe(csaGameSettings);
  });

  it("loginCSAGame/invalidState", () => {
    const store = createStore();
    store.loginCSAGame(csaGameSettings, { saveHistory: true });
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.appState).toBe(AppState.NORMAL);
  });

  it("startResearch/success", async () => {
    mockAPI.saveResearchSettings.mockResolvedValue();
    mockUSIPlayer.prototype.launch.mockResolvedValue();
    mockUSIPlayer.prototype.startResearch.mockResolvedValue();
    const store = createStore();
    store.showResearchDialog();
    store.startResearch(researchSettings);
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.researchState).toBe(ResearchState.RUNNING);
    expect(mockAPI.saveResearchSettings).toBeCalledTimes(1);
    expect(mockUSIPlayer).toBeCalledTimes(1);
    expect(mockUSIPlayer.mock.calls[0][0]).toStrictEqual(researchSettings.usi);
    expect(mockUSIPlayer.prototype.launch).toBeCalledTimes(1);
    // FIXME: 遅延実行の導入によってすぐに呼ばれなくなった。
    //expect(mockUSIPlayer.prototype.startResearch).toBeCalledTimes(1);
    mockUSIPlayer.prototype.close.mockResolvedValue();
    store.stopResearch();
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.appState).toBe(AppState.NORMAL);
    expect(mockUSIPlayer.prototype.close).toBeCalledTimes(1);
  });

  it("startResearch/invalidState", () => {
    const store = createStore();
    store.startResearch(researchSettings);
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.appState).toBe(AppState.NORMAL);
  });

  it("startAnalysis/success", async () => {
    mockAPI.saveAnalysisSettings.mockResolvedValue();
    mockAnalysisManager.prototype.start.mockResolvedValue();
    const store = createStore();
    store.showAnalysisDialog();
    store.startAnalysis(analysisSettings);
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.appState).toBe(AppState.ANALYSIS);
    expect(mockAPI.saveAnalysisSettings).toBeCalledTimes(1);
    expect(mockAPI.saveAnalysisSettings.mock.calls[0][0]).toBe(analysisSettings);
    expect(mockAnalysisManager).toBeCalledTimes(1);
    expect(mockAnalysisManager.prototype.start).toBeCalledTimes(1);
    expect(mockAnalysisManager.prototype.start.mock.calls[0][0]).toBe(analysisSettings);
  });

  it("startAnalysis/invalidState", () => {
    const store = createStore();
    store.startAnalysis(analysisSettings);
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.appState).toBe(AppState.NORMAL);
  });

  it("startBatchAnalysis/success", async () => {
    const batchAnalysisSettings: BatchAnalysisSettings = {
      source: "/path/to/records",
      sourceFormats: [RecordFileFormat.KIF],
      subdirectories: true,
      skipAnalyzed: true,
    };
    mockAPI.saveBatchAnalysisSettings.mockResolvedValue();
    mockAPI.saveAnalysisSettings.mockResolvedValue();
    mockBatchAnalysisManager.prototype.start.mockResolvedValue();
    const store = createStore();
    store.showAnalysisDialog("batch");
    expect(store.appState).toBe(AppState.ANALYSIS_DIALOG);
    expect(store.analysisDialogTarget).toBe("batch");
    store.startBatchAnalysis(batchAnalysisSettings, analysisSettings);
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.appState).toBe(AppState.BATCH_ANALYSIS);
    expect(mockAPI.saveBatchAnalysisSettings).toBeCalledTimes(1);
    expect(mockAPI.saveBatchAnalysisSettings.mock.calls[0][0]).toBe(batchAnalysisSettings);
    expect(mockAPI.saveAnalysisSettings).toBeCalledTimes(1);
    expect(mockAPI.saveAnalysisSettings.mock.calls[0][0]).toBe(analysisSettings);
    expect(mockBatchAnalysisManager.prototype.start).toBeCalledTimes(1);
    expect(mockBatchAnalysisManager.prototype.start.mock.calls[0][0]).toBe(batchAnalysisSettings);
    expect(mockBatchAnalysisManager.prototype.start.mock.calls[0][1]).toBe(analysisSettings);
    store.stopBatchAnalysis();
    expect(mockBatchAnalysisManager.prototype.stop).toBeCalledTimes(1);
  });

  it("startBatchAnalysis/invalidState", () => {
    const store = createStore();
    store.startBatchAnalysis(
      {
        source: "/path/to/records",
        sourceFormats: [RecordFileFormat.KIF],
        subdirectories: true,
        skipAnalyzed: true,
      },
      analysisSettings,
    );
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.appState).toBe(AppState.NORMAL);
  });

  it("startMateSearch/success", async () => {
    mockAPI.saveMateSearchSettings.mockResolvedValue();
    mockMateSearchManager.prototype.start.mockResolvedValue();
    const store = createStore();
    store.showMateSearchDialog();
    expect(store.appState).toBe(AppState.MATE_SEARCH_DIALOG);
    store.startMateSearch(mateSearchSettings);
    expect(useBusyState().isBusy).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.appState).toBe(AppState.MATE_SEARCH);
    expect(mockAPI.saveMateSearchSettings).toBeCalledWith(mateSearchSettings);
    expect(mockMateSearchManager.prototype.start).toBeCalledTimes(1);
    expect(mockMateSearchManager.prototype.start.mock.calls[0][0]).toBe(mateSearchSettings);
  });

  it("doMove", () => {
    mockAudio.playPieceBeat.mockReturnValue();
    const store = createStore();
    store.doMove(store.record.position.createMoveByUSI("4e4d") as Move);
    store.doMove(store.record.position.createMoveByUSI("2a2b") as Move);
    store.doMove(store.record.position.createMoveByUSI("3e3d") as Move);
    expect(store.record.current.ply).toBe(3);
    expect(store.record.position.sfen).toBe("rbs1k/3gp/5/PGS2/K2BR w - 1");
  });

  it("resetRecord", async () => {
    mockAPI.showOpenRecordDialog.mockResolvedValueOnce("/test/sample.csa");
    mockAPI.openRecord.mockResolvedValueOnce(
      new Uint8Array(convert(sampleCSA, { type: "arraybuffer", to: "SJIS" })),
    );
    const store = createStore();
    store.openRecord();
    await new Promise((resolve) => setTimeout(resolve));

    store.resetRecord();
    expect(useConfirmationStore().message).toBe("現在の棋譜は削除されます。よろしいですか？");
    useConfirmationStore().cancel();
    expect(store.record.moves.length).not.toBe(1);
    expect(store.recordFilePath).not.toBeUndefined();

    store.resetRecord();
    expect(useConfirmationStore().message).toBe("現在の棋譜は削除されます。よろしいですか？");
    useConfirmationStore().ok();
    expect(store.record.moves.length).toBe(1);
    expect(store.recordFilePath).toBeUndefined();
    expect(store.record.position.sfen).toBe("3k1/5/2G2/5/K4 b 2S2r2bg2p 1");

    store.resetRecord("hirateSetup");
    expect(useConfirmationStore().message).toBe("現在の棋譜は削除されます。よろしいですか？");
    useConfirmationStore().ok();
    expect(store.record.moves.length).toBe(1);
    expect(store.recordFilePath).toBeUndefined();
    expect(store.record.position.sfen).toBe(InitialPositionSFEN.STANDARD);
  });

  it("removeCurrentMove", () => {
    const store = createStore();
    store.pasteRecord(sampleBranchKIF);
    store.changePly(8);
    store.removeCurrentMove();
    expect(useConfirmationStore().message).toBeUndefined();
    expect(store.record.current.ply).toBe(7);
    expect(store.record.moves.length).toBe(8);
    store.removeCurrentMove();
    expect(useConfirmationStore().message).toBeUndefined();
    expect(store.record.current.ply).toBe(6);
    expect(store.record.moves.length).toBe(8);
    store.removeCurrentMove();
    expect(useConfirmationStore().message).toBe("6手目以降を削除します。よろしいですか？");
    useConfirmationStore().cancel();
    expect(store.record.current.ply).toBe(6);
    expect(store.record.moves.length).toBe(8);
    store.removeCurrentMove();
    expect(useConfirmationStore().message).toBe("6手目以降を削除します。よろしいですか？");
    useConfirmationStore().ok();
    expect(store.record.current.ply).toBe(5);
    expect(store.record.moves.length).toBe(6);
  });

  it("copyRecord", async () => {
    const writeText = vi.fn();
    vi.spyOn(global, "navigator", "get").mockReturnValueOnce(
      Object.assign(navigator, {
        clipboard: {
          writeText,
        },
      }),
    );
    const store = createStore();
    store.pasteRecord("position startpos moves 4e4d 2a2b 3e3d 1b1c");
    store.changePly(2);

    store.copyRecordKIF();
    expect(writeText).lastCalledWith(
      "手合割：5五将棋\r\n" +
        "手数----指手---------消費時間--\r\n" +
        "   1 ４四金(45)   ( 0:00/00:00:00)\r\n" +
        "   2 ２二金(21)   ( 0:00/00:00:00)\r\n" +
        "   3 ３四銀(35)   ( 0:00/00:00:00)\r\n" +
        "   4 １三歩(12)   ( 0:00/00:00:00)\r\n",
    );

    store.copyRecordKIF({ fromCurrentPosition: true });
    expect(writeText).lastCalledWith(
      "後手の持駒：なし\r\n" +
        "  ５ ４ ３ ２ １\r\n" +
        "+---------------+\r\n" +
        "|v飛v角v銀 ・v玉|一\r\n" +
        "| ・ ・ ・v金v歩|二\r\n" +
        "| ・ ・ ・ ・ ・|三\r\n" +
        "| 歩 金 ・ ・ ・|四\r\n" +
        "| 玉 ・ 銀 角 飛|五\r\n" +
        "+---------------+\r\n" +
        "先手の持駒：なし\r\n" +
        "先手番\r\n" +
        "手数----指手---------消費時間--\r\n" +
        "   1 ３四銀(35)   ( 0:00/00:00:00)\r\n" +
        "   2 １三歩(12)   ( 0:00/00:00:00)\r\n",
    );

    store.copyRecordKI2();
    expect(writeText).lastCalledWith("手合割：5五将棋\r\n▲４四金    △２二金    ▲３四銀    △１三歩");

    store.copyRecordKI2({ fromCurrentPosition: true });
    expect(writeText).lastCalledWith(
      "後手の持駒：なし\r\n" +
        "  ５ ４ ３ ２ １\r\n" +
        "+---------------+\r\n" +
        "|v飛v角v銀 ・v玉|一\r\n" +
        "| ・ ・ ・v金v歩|二\r\n" +
        "| ・ ・ ・ ・ ・|三\r\n" +
        "| 歩 金 ・ ・ ・|四\r\n" +
        "| 玉 ・ 銀 角 飛|五\r\n" +
        "+---------------+\r\n" +
        "先手の持駒：なし\r\n" +
        "先手番\r\n" +
        "▲３四銀    △１三歩",
    );

    // 5五将棋の初期局面も "PI" ではなく盤面を明示する (PI は他のソフトウェアでは本将棋の平手になる)
    store.copyRecordCSA();
    expect(writeText).lastCalledWith(
      "V2.2\r\n" +
        "P1-HI-KA-GI-KI-OU\r\n" +
        "P2 *  *  *  * -FU\r\n" +
        "P3 *  *  *  *  * \r\n" +
        "P4+FU *  *  *  * \r\n" +
        "P5+OU+KI+GI+KA+HI\r\n" +
        "P+\r\n" +
        "P-\r\n" +
        "+\r\n+4544KI\r\nT0\r\n-2122KI\r\nT0\r\n+3534GI\r\nT0\r\n-1213FU\r\nT0\r\n",
    );

    store.copyRecordCSA({ fromCurrentPosition: true });
    expect(writeText).lastCalledWith(
      "V2.2\r\n" +
        "P1-HI-KA-GI * -OU\r\n" +
        "P2 *  *  * -KI-FU\r\n" +
        "P3 *  *  *  *  * \r\n" +
        "P4+FU+KI *  *  * \r\n" +
        "P5+OU * +GI+KA+HI\r\n" +
        "P+\r\n" +
        "P-\r\n" +
        "+\r\n+3534GI\r\nT0\r\n-1213FU\r\nT0\r\n",
    );

    await useAppSettings().updateAppSettings({ useCSAV3: true });
    store.copyRecordCSA();
    expect(writeText).lastCalledWith(
      "'CSA encoding=UTF-8\r\nV3.0\r\n" +
        "P1-HI-KA-GI-KI-OU\r\n" +
        "P2 *  *  *  * -FU\r\n" +
        "P3 *  *  *  *  * \r\n" +
        "P4+FU *  *  *  * \r\n" +
        "P5+OU+KI+GI+KA+HI\r\n" +
        "P+\r\n" +
        "P-\r\n" +
        "+\r\n+4544KI\r\nT0\r\n-2122KI\r\nT0\r\n+3534GI\r\nT0\r\n-1213FU\r\nT0\r\n",
    );

    // 既定では 5五将棋の初期局面も SFEN で明示する (startpos は他のソフトウェアでは本将棋の平手になる)
    store.copyRecordUSI("all");
    expect(writeText).lastCalledWith(
      "position sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 4e4d 2a2b 3e3d 1b1c",
    );

    store.copyRecordUSI("before");
    expect(writeText).lastCalledWith("position sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 4e4d 2a2b");

    await useAppSettings().updateAppSettings({ enableUSIFileStartpos: true });
    store.copyRecordUSI("all");
    expect(writeText).lastCalledWith("position startpos moves 4e4d 2a2b 3e3d 1b1c");

    store.copyRecordUSI("before");
    expect(writeText).lastCalledWith("position startpos moves 4e4d 2a2b");

    store.copyRecordUSI("after");
    expect(writeText).lastCalledWith("position sfen rbs1k/3gp/5/PG3/K1SBR b - 1 moves 3e3d 1b1c");

    store.copyRecordJKF();
    expect(writeText).lastCalledWith(
      '{"header":{},"initial":{"preset":"OTHER","data":{"color":0,"board":[[{"color":1,"kind":"OU"},{"color":1,"kind":"FU"},{},{},{"color":0,"kind":"HI"}],[{"color":1,"kind":"KI"},{},{},{},{"color":0,"kind":"KA"}],[{"color":1,"kind":"GI"},{},{},{},{"color":0,"kind":"GI"}],[{"color":1,"kind":"KA"},{},{},{},{"color":0,"kind":"KI"}],[{"color":1,"kind":"HI"},{},{},{"color":0,"kind":"FU"},{"color":0,"kind":"OU"}]],"hands":[{"FU":0,"KY":0,"KE":0,"GI":0,"KI":0,"KA":0,"HI":0},{"FU":0,"KY":0,"KE":0,"GI":0,"KI":0,"KA":0,"HI":0}]}},"moves":[{},{"time":{"now":{"m":0,"s":0},"total":{"h":0,"m":0,"s":0}},"move":{"color":0,"piece":"KI","to":{"x":4,"y":4},"from":{"x":4,"y":5}}},{"time":{"now":{"m":0,"s":0},"total":{"h":0,"m":0,"s":0}},"move":{"color":1,"piece":"KI","to":{"x":2,"y":2},"from":{"x":2,"y":1}}},{"time":{"now":{"m":0,"s":0},"total":{"h":0,"m":0,"s":0}},"move":{"color":0,"piece":"GI","to":{"x":3,"y":4},"from":{"x":3,"y":5}}},{"time":{"now":{"m":0,"s":0},"total":{"h":0,"m":0,"s":0}},"move":{"color":1,"piece":"FU","to":{"x":1,"y":3},"from":{"x":1,"y":2}}}]}',
    );

    store.copyRecordUSEN();
    expect(writeText).lastCalledWith("~0.4x60524sm15i.");
  });

  it("copyBoard", () => {
    const writeText = vi.fn();
    vi.spyOn(global, "navigator", "get").mockReturnValueOnce(
      Object.assign(navigator, {
        clipboard: {
          writeText,
        },
      }),
    );
    const store = createStore();
    store.pasteRecord(sampleKIF);

    store.copyBoardSFEN();
    expect(writeText).lastCalledWith("rbsgk/4p/5/P4/KGSBR b - 1");

    store.copyBoardBOD();
    expect(writeText).lastCalledWith(`後手の持駒：なし
  ５ ４ ３ ２ １
+---------------+
|v飛v角v銀v金v玉|一
| ・ ・ ・ ・v歩|二
| ・ ・ ・ ・ ・|三
| 歩 ・ ・ ・ ・|四
| 玉 金 銀 角 飛|五
+---------------+
先手の持駒：なし
先手番
手数＝0    まで
`);
  });

  it("pasteRecord/kif/success", () => {
    const store = createStore();
    store.pasteRecord(sampleKIF);
    const moves = store.record.moves;
    expect(moves.length).toBe(11);
    expect(moves[1].comment).toBe("通常コメント\n");
    expect(moves[1].customData).toStrictEqual({});
    expect(moves[2].comment).toBe("#評価値=108\n");
    const customData = moves[2].customData as RecordCustomData;
    expect(customData.researchInfo?.score).toBe(108);
    expect(useErrorStore().hasError).toBeFalsy();
    expect(store.isRecordFileUnsaved).toBeTruthy();

    store.changePly(4);

    store.pasteRecord(sampleKIF2, "mergeIntoRoot");
    expect(exportKI2(store.record)).toBe(`手合割：5五将棋
▲４四金
*通常コメント
△２二金
*#評価値=108
▲３四銀    △１三歩    ▲１四角    △２三金    ▲５三歩    △５二飛
▲４三金    △３二角

変化：1手
▲５三歩    △３二角    ▲５二歩`);

    store.pasteRecord(sampleKIF2, "mergeIntoCurrent");
    expect(exportKI2(store.record)).toBe(`手合割：5五将棋
▲４四金
*通常コメント
△２二金
*#評価値=108
▲３四銀    △１三歩    ▲１四角    △２三金    ▲５三歩    △５二飛
▲４三金    △３二角

変化：5手
▲５三歩    △３二角    ▲５二歩

変化：1手
▲５三歩    △３二角    ▲５二歩`);
  });

  it("pasteRecord/csa/success", () => {
    const store = createStore();
    store.pasteRecord(sampleCSA);
    const moves = store.record.moves;
    expect(moves.length).toBe(5);
    store.changePly(1);
    expect(store.record.current.comment).toBe("初手へのコメント\n* 30003 2a1b\n");
    const customData1 = store.record.current.customData as RecordCustomData;
    expect(customData1.playerSearchInfo?.score).toBe(30003);
    store.changePly(2);
    expect(store.record.current.comment).toBe("* 30002\n");
    const customData2 = store.record.current.customData as RecordCustomData;
    expect(customData2.playerSearchInfo?.score).toBe(30002);
    expect(useErrorStore().hasError).toBeFalsy();
    expect(store.isRecordFileUnsaved).toBeTruthy();
  });

  it("pasteRecord/usen/success", () => {
    const store = createStore();
    // src/tests/mock/minishogi.ts の LINE1 (10手) と投了
    store.pasteRecord("~0.4x60524sm15i4o01a23wq0iq3s60e4.r");
    expect(store.record.getUSI({ allMoves: true })).toBe(
      "position startpos moves 4e4d 2a2b 3e3d 1b1c 2e1d 2b2c 5d5c 5a5b 4d4c 4a3b",
    );
    expect(store.record.moves).toHaveLength(12);
  });

  it("pasteRecord/invalidState", () => {
    const store = createStore();
    store.showGameDialog();
    store.pasteRecord(sampleKIF);
    const moves = store.record.moves;
    expect(moves.length).toBe(1);
    expect(useErrorStore().hasError).toBeFalsy();
    expect(store.isRecordFileUnsaved).toBeFalsy();
  });

  it("openRecord/kif/success", async () => {
    mockAPI.showOpenRecordDialog.mockResolvedValue("/test/sample.kif");
    mockAPI.openRecord.mockResolvedValue(
      new Uint8Array(convert(sampleKIF, { type: "arraybuffer", to: "SJIS" })),
    );
    const store = createStore();
    store.openRecord();
    expect(useBusyState().isBusy).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(useErrorStore().errors).toStrictEqual([]);
    expect(store.recordFilePath).toBe("/test/sample.kif");
    const moves = store.record.moves;
    expect(moves.length).toBe(11);
    expect(moves[1].comment).toBe("通常コメント\n");
    expect(moves[1].customData).toStrictEqual({});
    expect(moves[2].comment).toBe("#評価値=108\n");
    const customData = moves[2].customData as RecordCustomData;
    expect(customData.researchInfo?.score).toBe(108);
    expect(useErrorStore().hasError).toBeFalsy();
    expect(store.isRecordFileUnsaved).toBeFalsy();
  });

  it("openRecord/kif-utf8/success", async () => {
    mockAPI.showOpenRecordDialog.mockResolvedValue("/test/sample.kif");
    mockAPI.openRecord.mockResolvedValue(
      new Uint8Array(convert(sampleKIF, { type: "arraybuffer", to: "UTF8" })),
    );
    const store = createStore();
    store.openRecord();
    expect(useBusyState().isBusy).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(useErrorStore().errors).toStrictEqual([]);
    expect(store.recordFilePath).toBe("/test/sample.kif");
    const moves = store.record.moves;
    expect(moves.length).toBe(11);
    expect(moves[1].comment).toBe("通常コメント\n");
    expect(moves[1].customData).toStrictEqual({});
    expect(moves[2].comment).toBe("#評価値=108\n");
    const customData = moves[2].customData as RecordCustomData;
    expect(customData.researchInfo?.score).toBe(108);
    expect(useErrorStore().hasError).toBeFalsy();
    expect(store.isRecordFileUnsaved).toBeFalsy();
  });

  it("openRecord/kifu/success", async () => {
    mockAPI.showOpenRecordDialog.mockResolvedValue("/test/sample.kifu");
    mockAPI.openRecord.mockResolvedValue(
      new Uint8Array(convert(sampleKIF, { type: "arraybuffer", to: "UTF8" })),
    );
    const store = createStore();
    store.openRecord();
    expect(useBusyState().isBusy).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(useErrorStore().errors).toStrictEqual([]);
    expect(store.recordFilePath).toBe("/test/sample.kifu");
    const moves = store.record.moves;
    expect(moves.length).toBe(11);
    expect(moves[1].comment).toBe("通常コメント\n");
    expect(moves[1].customData).toStrictEqual({});
    expect(moves[2].comment).toBe("#評価値=108\n");
    const customData = moves[2].customData as RecordCustomData;
    expect(customData.researchInfo?.score).toBe(108);
    expect(useErrorStore().hasError).toBeFalsy();
    expect(store.isRecordFileUnsaved).toBeFalsy();
  });

  it("openRecord/csa/success", async () => {
    mockAPI.showOpenRecordDialog.mockResolvedValue("/test/sample.csa");
    mockAPI.openRecord.mockResolvedValue(new TextEncoder().encode(sampleCSA));
    const store = createStore();
    store.openRecord();
    expect(useBusyState().isBusy).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(useErrorStore().errors).toStrictEqual([]);
    expect(store.recordFilePath).toBe("/test/sample.csa");
    const moves = store.record.moves;
    expect(moves.length).toBe(5);
    expect(useErrorStore().hasError).toBeFalsy();
    expect(mockAPI.showOpenRecordDialog).toBeCalledTimes(1);
    expect(mockAPI.openRecord).toBeCalledTimes(1);
    expect(mockAPI.openRecord.mock.calls[0][0]).toBe("/test/sample.csa");
    expect(store.isRecordFileUnsaved).toBeFalsy();
  });

  it("openRecord/invalidState", () => {
    const store = createStore();
    store.showGameDialog();
    store.openRecord();
    const moves = store.record.moves;
    expect(moves.length).toBe(1);
    expect(useErrorStore().hasError).toBeTruthy();
    expect(store.recordFilePath).toBeUndefined();
  });

  it("openRecord/cancel", async () => {
    mockAPI.showOpenRecordDialog.mockResolvedValue("");
    const store = createStore();
    store.openRecord();
    expect(useBusyState().isBusy).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.recordFilePath).toBeUndefined();
    expect(useErrorStore().hasError).toBeFalsy();
  });

  it("saveRecord/success", async () => {
    mockAPI.showSaveRecordDialog.mockResolvedValue("/test/sample.csa");
    mockAPI.saveRecord.mockResolvedValue();
    const store = createStore();
    store.saveRecord();
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.recordFilePath).toBe("/test/sample.csa");
    expect(useErrorStore().hasError).toBeFalsy();
    expect(mockAPI.showSaveRecordDialog).toBeCalledTimes(1);
    expect(mockAPI.saveRecord).toBeCalledTimes(1);
    expect(mockAPI.saveRecord.mock.calls[0][0]).toBe("/test/sample.csa");
    const data = new TextDecoder().decode(mockAPI.saveRecord.mock.calls[0][1]);
    expect(data).toMatch(/^V2\.2/);
    expect(store.isRecordFileUnsaved).toBeFalsy();
  });

  it("saveRecord/invalidState", () => {
    const store = createStore();
    store.showGameDialog();
    store.saveRecord();
    expect(useErrorStore().hasError).toBeFalsy();
    expect(store.recordFilePath).toBeUndefined();
  });

  it("saveRecord/cancel", async () => {
    mockAPI.showSaveRecordDialog.mockResolvedValue("");
    const store = createStore();
    store.saveRecord();
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.recordFilePath).toBeUndefined();
    expect(useErrorStore().hasError).toBeFalsy();
    expect(mockAPI.showSaveRecordDialog).toBeCalledTimes(1);
    expect(mockAPI.saveRecord).toBeCalledTimes(0);
  });

  it("saveRecord/noOverwrite", async () => {
    mockAPI.openRecord.mockResolvedValue(
      new Uint8Array(convert(sampleKIF, { type: "arraybuffer", to: "SJIS" })),
    );
    mockAPI.showSaveRecordDialog.mockResolvedValue("/test/sample2.csa");
    mockAPI.saveRecord.mockResolvedValue();
    const store = createStore();
    store.openRecord("/test/sample1.csa");
    await new Promise((resolve) => setTimeout(resolve));
    store.saveRecord();
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.recordFilePath).toBe("/test/sample2.csa");
    expect(useErrorStore().hasError).toBeFalsy();
    expect(store.isRecordFileUnsaved).toBeFalsy();
    expect(mockAPI.showSaveRecordDialog).toBeCalledTimes(1);
    expect(mockAPI.saveRecord).toBeCalledTimes(1);
  });

  it("saveRecord/overwrite", async () => {
    mockAPI.openRecord.mockResolvedValue(
      new Uint8Array(convert(sampleKIF, { type: "arraybuffer", to: "SJIS" })),
    );
    mockAPI.showSaveRecordDialog.mockResolvedValue("/test/sample2.csa");
    mockAPI.saveRecord.mockResolvedValue();
    const store = createStore();
    store.openRecord("/test/sample1.csa");
    await new Promise((resolve) => setTimeout(resolve));
    store.saveRecord({ overwrite: true });
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.recordFilePath).toBe("/test/sample1.csa");
    expect(useErrorStore().hasError).toBeFalsy();
    expect(store.isRecordFileUnsaved).toBeFalsy();
    expect(mockAPI.showSaveRecordDialog).toBeCalledTimes(0);
    expect(mockAPI.saveRecord).toBeCalledTimes(1);
  });

  it("saveRecord/specificFormat", async () => {
    mockAPI.showSaveRecordDialog.mockResolvedValue("/test/sample.jkf");
    mockAPI.saveRecord.mockResolvedValue();
    const store = createStore();
    store.saveRecord({ format: RecordFileFormat.JKF });
    await new Promise((resolve) => setTimeout(resolve));
    expect(useBusyState().isBusy).toBeFalsy();
    expect(store.recordFilePath).toBe("/test/sample.jkf");
    expect(useErrorStore().hasError).toBeFalsy();
    expect(mockAPI.showSaveRecordDialog).toBeCalledTimes(1);
    expect(mockAPI.showSaveRecordDialog.mock.calls[0][0]).toMatch(/\.jkf$/);
    expect(mockAPI.saveRecord).toBeCalledTimes(1);
    expect(mockAPI.saveRecord.mock.calls[0][0]).toBe("/test/sample.jkf");
    const data = new TextDecoder().decode(mockAPI.saveRecord.mock.calls[0][1]);
    expect(data).toMatch(/^\{.*\}$/);
    expect(store.isRecordFileUnsaved).toBeFalsy();
  });

  it("saveRecord/useUTF8ForKifAndKi2/disabled", async () => {
    await useAppSettings().updateAppSettings({ returnCode: "\n" });
    const store = createStore();
    mockAPI.saveRecord.mockResolvedValue();

    store.pasteRecord(sampleEncodingKIF);

    // KIF: save as .kif, expect SJIS output matching sjis.kif
    mockAPI.showSaveRecordDialog.mockResolvedValueOnce("/test/output.kif");
    store.saveRecord();
    await new Promise((resolve) => setTimeout(resolve));
    expect(useErrorStore().hasError).toBeFalsy();
    expect(new Uint8Array(mockAPI.saveRecord.mock.calls[0][1])).toEqual(
      new Uint8Array(fs.readFileSync("src/tests/testdata/encoding/sjis.kif")),
    );

    // KI2: save as .ki2, expect SJIS output matching sjis.ki2
    mockAPI.showSaveRecordDialog.mockResolvedValueOnce("/test/output.ki2");
    store.saveRecord();
    await new Promise((resolve) => setTimeout(resolve));
    expect(useErrorStore().hasError).toBeFalsy();
    expect(new Uint8Array(mockAPI.saveRecord.mock.calls[1][1])).toEqual(
      new Uint8Array(fs.readFileSync("src/tests/testdata/encoding/sjis.ki2")),
    );
  });

  it("saveRecord/useUTF8ForKifAndKi2/enabled", async () => {
    await useAppSettings().updateAppSettings({ returnCode: "\n", useUTF8ForKifAndKi2: true });
    const store = createStore();
    mockAPI.saveRecord.mockResolvedValue();

    store.pasteRecord(sampleEncodingKIF);

    // KIF: save as .kif, expect UTF-8 output matching utf8.kif
    mockAPI.showSaveRecordDialog.mockResolvedValueOnce("/test/output.kif");
    store.saveRecord();
    await new Promise((resolve) => setTimeout(resolve));
    expect(useErrorStore().hasError).toBeFalsy();
    expect(new Uint8Array(mockAPI.saveRecord.mock.calls[0][1])).toEqual(
      new Uint8Array(fs.readFileSync("src/tests/testdata/encoding/utf8.kif")),
    );

    // KI2: save as .ki2, expect UTF-8 output matching utf8.ki2
    mockAPI.showSaveRecordDialog.mockResolvedValueOnce("/test/output.ki2");
    store.saveRecord();
    await new Promise((resolve) => setTimeout(resolve));
    expect(useErrorStore().hasError).toBeFalsy();
    expect(new Uint8Array(mockAPI.saveRecord.mock.calls[1][1])).toEqual(
      new Uint8Array(fs.readFileSync("src/tests/testdata/encoding/utf8.ki2")),
    );
  });

  it("showJishogiPoints", () => {
    const store = createStore();
    // 5五将棋の初期局面: 双方とも飛角各5点・金銀歩各1点で合計13点、敵陣 (1段目) に駒は無い。
    store.pasteRecord("position sfen rbsgk/4p/5/P4/KGSBR b - 1");
    store.showJishogiPoints();
    expect(useMessageStore().message).toStrictEqual({
      text: "持将棋の点数",
      attachments: [
        {
          type: "list",
          items: [
            {
              text: "先手",
              children: [
                "Points (Total): 13",
                "Points (Declaration): 0",
                "Rule-24: LOSE",
                "Rule-27: LOSE",
              ],
            },
            {
              text: "後手",
              children: [
                "Points (Total): 13",
                "Points (Declaration): 0",
                "Rule-24: LOSE",
                "Rule-27: LOSE",
              ],
            },
          ],
        },
      ],
      withCopyButton: true,
    });
    useMessageStore().dequeue();

    // 先手: 敵陣の竜 (5点) と持ち駒の角 (5点)。後手: 持ち駒のみ (飛角各5点・金銀歩各2枚で16点)。
    // 5五将棋では敵陣に10枚以上の駒を入れられないため、宣言はいずれも負けになる。
    store.pasteRecord("position sfen +R1K1k/5/5/5/5 b Brb2g2s2p 1");
    store.showJishogiPoints();
    expect(useMessageStore().message).toStrictEqual({
      text: "持将棋の点数",
      attachments: [
        {
          type: "list",
          items: [
            {
              text: "先手",
              children: [
                "Points (Total): 10",
                "Points (Declaration): 10",
                "Rule-24: LOSE",
                "Rule-27: LOSE",
              ],
            },
            {
              text: "後手",
              children: [
                "Points (Total): 16",
                "Points (Declaration): 16",
                "Rule-24: LOSE",
                "Rule-27: LOSE",
              ],
            },
          ],
        },
      ],
      withCopyButton: true,
    });
  });
});
