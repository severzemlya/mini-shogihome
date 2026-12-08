import api, { API } from "@/renderer/ipc/api.js";
import { defaultAppSettings } from "@/common/settings/app.js";
import { BookStore } from "@/renderer/store/book.js";
import { useAppSettings } from "@/renderer/store/settings.js";
import { useErrorStore } from "@/renderer/store/error.js";
import { Record } from "tsshogi";
import { Mocked } from "vitest";
import { defaultBookSession } from "@/common/book";

vi.mock("@/renderer/ipc/api.js");

const mockAPI = api as Mocked<API>;

describe("store/book", () => {
  afterEach(async () => {
    vi.clearAllMocks();
    await useAppSettings().updateAppSettings(defaultAppSettings());
  });

  describe("openBookFile", () => {
    it("show book view after opening", async () => {
      mockAPI.showOpenBookDialog.mockResolvedValue("/path/to/book.db");
      mockAPI.openBook.mockResolvedValue();
      mockAPI.getBookFormat.mockResolvedValue("yane2016");
      mockAPI.searchBookEntry.mockResolvedValue(null);
      const store = new BookStore(new Record()).reactive;
      expect(store.visible).toBeFalsy();
      store.openBookFile();
      await vi.waitFor(() => expect(store.visible).toBeTruthy());
      expect(mockAPI.openBook).toHaveBeenCalledTimes(1);
    });

    it("canceled", async () => {
      mockAPI.showOpenBookDialog.mockResolvedValue("");
      const store = new BookStore(new Record()).reactive;
      store.openBookFile();
      await vi.waitFor(() => expect(mockAPI.showOpenBookDialog).toHaveBeenCalledTimes(1));
      await new Promise((resolve) => setTimeout(resolve));
      expect(mockAPI.openBook).not.toHaveBeenCalled();
      expect(store.visible).toBeFalsy();
    });
  });

  describe("errors", () => {
    it("clear moves when search fails", async () => {
      mockAPI.searchBookEntry.mockResolvedValue({
        moves: [{ usi: "5d5c", count: 1 }],
        comment: "comment",
      });
      const store = new BookStore(new Record());
      await store.reloadBookMoves();
      expect(store.moves).toHaveLength(1);
      expect(store.positionProperties.comment).toBe("comment");

      // 定跡が閉じられた場合など
      mockAPI.searchBookEntry.mockRejectedValue(new Error("closed"));
      await store.reloadBookMoves();
      expect(store.moves).toHaveLength(0);
      expect(store.positionProperties).toEqual({});
      expect(useErrorStore().hasError).toBeTruthy();
      useErrorStore().clear();
    });

    it("reload moves when save fails", async () => {
      mockAPI.searchBookEntry.mockResolvedValue({ moves: [{ usi: "5d5c", count: 1 }] });
      const store = new BookStore(new Record());
      await store.reloadBookMoves();
      expect(store.moves).toHaveLength(1);

      mockAPI.showSaveBookDialog.mockResolvedValue("/path/to/book.sbk");
      mockAPI.saveBook.mockRejectedValue(new Error("crashed"));
      mockAPI.searchBookEntry.mockResolvedValue(null);
      store.saveBookFile();
      await vi.waitFor(() => expect(store.moves).toHaveLength(0));
      expect(mockAPI.saveBook).toHaveBeenCalledTimes(1);
      expect(useErrorStore().hasError).toBeTruthy();
      useErrorStore().clear();
    });
  });

  describe("searchMoves", () => {
    // 初期局面から 2e1d の後の局面と、それを反転させた局面 (初期局面から後手が 4a5b と指した後の局面)
    const sfen = "rbsgk/4p/5/P3B/KGS1R w - 1";
    const sfen_r = "r1sgk/b3p/5/P4/KGSBR b - 1";

    it("match", async () => {
      await useAppSettings().updateAppSettings({
        flippedBook: true,
      });
      mockAPI.searchBookEntry.mockResolvedValue({
        moves: [
          { usi: "4a3b", comment: "foo" },
          { usi: "1b1c", comment: "bar" },
        ],
      });
      const record = new Record();
      const store = new BookStore(record);
      const moves = store.searchMoves(sfen);
      await expect(moves).resolves.toEqual([
        { usi: "4a3b", comment: "foo" },
        { usi: "1b1c", comment: "bar" },
      ]);
      expect(mockAPI.searchBookEntry).toHaveBeenCalledTimes(1);
      expect(mockAPI.searchBookEntry).toHaveBeenNthCalledWith(1, defaultBookSession, sfen);
    });

    it("match/flipped", async () => {
      await useAppSettings().updateAppSettings({
        flippedBook: true,
      });
      mockAPI.searchBookEntry.mockResolvedValueOnce(null);
      mockAPI.searchBookEntry.mockResolvedValueOnce({
        moves: [
          { usi: "4a3b", comment: "foo" },
          { usi: "1b1c", comment: "bar" },
        ],
      });
      const record = new Record();
      const store = new BookStore(record);
      const moves = store.searchMoves(sfen_r);
      await expect(moves).resolves.toEqual([
        { usi: "2e3d", comment: "foo" },
        { usi: "5d5c", comment: "bar" },
      ]);
      expect(mockAPI.searchBookEntry).toHaveBeenCalledTimes(2);
      expect(mockAPI.searchBookEntry).toHaveBeenNthCalledWith(1, defaultBookSession, sfen_r);
      expect(mockAPI.searchBookEntry).toHaveBeenNthCalledWith(2, defaultBookSession, sfen);
    });

    it("no match", async () => {
      await useAppSettings().updateAppSettings({
        flippedBook: false,
      });
      mockAPI.searchBookEntry.mockResolvedValue(null);
      const record = new Record();
      const store = new BookStore(record);
      const moves = store.searchMoves(sfen);
      await expect(moves).resolves.toEqual([]);
      expect(mockAPI.searchBookEntry).toHaveBeenCalledTimes(1);
      expect(mockAPI.searchBookEntry).toHaveBeenNthCalledWith(1, defaultBookSession, sfen);
    });
  });

  describe("reloadBookMoves", () => {
    it("positionProperties", async () => {
      await useAppSettings().updateAppSettings({
        flippedBook: false,
      });
      mockAPI.searchBookEntry.mockResolvedValue({
        moves: [{ usi: "5d5c", usi2: "1b1c", score: 42, sbkId: 123 }],
        comment: "positional comment",
        minPly: 10,
        games: 8,
        wonBlack: 5,
        wonWhite: 3,
      });
      const record = new Record();
      const store = new BookStore(record);
      await store.reloadBookMoves();
      expect(store.moves).toEqual([
        { usi: "5d5c", usi2: "1b1c", score: 42, sbkId: 123, repetition: 0 },
      ]);
      expect(store.positionProperties).toEqual({
        comment: "positional comment",
        minPly: 10,
        games: 8,
        wonBlack: 5,
        wonWhite: 3,
        sbkEvals: undefined,
      });
    });

    it("positionProperties/flipped", async () => {
      await useAppSettings().updateAppSettings({
        flippedBook: true,
      });
      mockAPI.searchBookEntry.mockResolvedValueOnce(null);
      mockAPI.searchBookEntry.mockResolvedValueOnce({
        moves: [{ usi: "5d5c" }],
        games: 8,
        wonBlack: 5,
        wonWhite: 3,
      });
      const record = new Record();
      const store = new BookStore(record);
      await store.reloadBookMoves();
      // 反転局面の定跡を利用する場合は先手勝ちと後手勝ちを入れ替える。
      expect(store.positionProperties.wonBlack).toBe(3);
      expect(store.positionProperties.wonWhite).toBe(5);
      expect(store.moves[0].usi).toBe("1b1c");
    });

    it("updatePositionComment/flipped", async () => {
      await useAppSettings().updateAppSettings({
        flippedBook: true,
      });
      mockAPI.searchBookEntry.mockResolvedValueOnce(null);
      mockAPI.searchBookEntry.mockResolvedValueOnce({
        moves: [{ usi: "5d5c" }],
      });
      mockAPI.updateBookPositionComment.mockResolvedValue();
      const record = new Record();
      const store = new BookStore(record);
      await store.reloadBookMoves();
      mockAPI.searchBookEntry.mockResolvedValue({ moves: [{ usi: "5d5c" }], comment: "new" });
      await store.updatePositionComment("new");
      // 反転局面の定跡を表示している場合はコメントも反転局面に対して書き込む。
      expect(mockAPI.updateBookPositionComment).toHaveBeenCalledWith(
        defaultBookSession,
        expect.stringContaining(" w "),
        "new",
      );
    });
  });
});
