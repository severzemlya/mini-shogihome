import { shallowMount } from "@vue/test-utils";
import BoardView from "@/renderer/view/primitive/BoardView.vue";
import { ImmutablePosition, Position, PositionChange, Square } from "tsshogi";
import { RectSize } from "@/common/assets/geometry.js";
import {
  BoardImageType,
  BoardLabelType,
  KingPieceType,
  PieceStandImageType,
} from "@/common/settings/app.js";

const mountEditable = (position: ImmutablePosition) =>
  shallowMount(BoardView, {
    props: {
      boardImageType: BoardImageType.LIGHT,
      pieceStandImageType: PieceStandImageType.STANDARD,
      pieceImageUrlTemplate: "./piece/hitomoji/${piece}.png",
      kingPieceType: KingPieceType.GYOKU_AND_OSHO,
      boardLabelType: BoardLabelType.STANDARD,
      maxSize: new RectSize(800, 600),
      position,
      allowEdit: true,
    },
  });

describe("BoardView", () => {
  it("hitomoji", () => {
    const position = new Position();
    const wrapper = shallowMount(BoardView, {
      props: {
        boardImageType: BoardImageType.LIGHT,
        pieceStandImageType: PieceStandImageType.STANDARD,
        pieceImageUrlTemplate: "./piece/hitomoji/${piece}.png",
        kingPieceType: KingPieceType.GYOKU_AND_OSHO,
        boardLabelType: BoardLabelType.STANDARD,
        maxSize: new RectSize(800, 600),
        position,
      },
    });
    const imgs = wrapper.findAll("img");
    expect(
      imgs.filter((img) => img.attributes()["src"] === "./board/wood_light.webp"),
    ).toHaveLength(1);
    expect(
      imgs.filter((img) => img.attributes()["src"] === "./piece/hitomoji/white_bishop.png"),
    ).toHaveLength(1);
    expect(
      imgs.filter((img) => img.attributes()["src"] === "./piece/hitomoji/black_rook.png"),
    ).toHaveLength(1);
    expect(
      imgs.filter((img) => img.attributes()["src"] === "./piece/hitomoji/black_gold.png"),
    ).toHaveLength(1);
    expect(
      imgs.filter((img) => img.attributes()["src"] === "./piece/hitomoji_gothic/black_gold.png"),
    ).toHaveLength(0);
  });

  describe("局面編集", () => {
    // 2つのマスを順番にクリックして emit される変更の列を取得する。
    const editSquares = async (position: ImmutablePosition, from: Square, to: Square) => {
      const wrapper = mountEditable(position);
      const squares = wrapper.find(".board.operation").findAll("div");
      await squares[from.index].trigger("click");
      await squares[to.index].trigger("click");
      const events = wrapper.emitted("edit") as [PositionChange[]][];
      expect(events).toHaveLength(1);
      return events[0][0];
    };

    it("移動先に駒がある場合は移動する駒の側の駒台へ移す", async () => {
      const position = new Position();
      const changes = await editSquares(position, new Square(2, 5), new Square(1, 2));
      expect(changes).toEqual([
        { move: { from: new Square(1, 2), to: "black" } },
        { move: { from: new Square(2, 5), to: new Square(1, 2) } },
      ]);
      const edited = position.clone();
      for (const change of changes) {
        expect(edited.edit(change)).toBeTruthy();
      }
      expect(edited.sfen).toBe("rbsgk/4B/5/P4/KGS1R b P 1");
    });

    it("移動先に同じ側の駒がある場合も駒台へ移す", async () => {
      const position = new Position();
      const changes = await editSquares(position, new Square(2, 5), new Square(3, 5));
      expect(changes).toEqual([
        { move: { from: new Square(3, 5), to: "black" } },
        { move: { from: new Square(2, 5), to: new Square(3, 5) } },
      ]);
    });

    it("移動先が玉の場合は入れ替える", async () => {
      const position = new Position();
      const changes = await editSquares(position, new Square(2, 5), new Square(1, 1));
      expect(changes).toEqual([{ move: { from: new Square(2, 5), to: new Square(1, 1) } }]);
    });

    it("移動先が空のマスの場合は移動のみ", async () => {
      const position = new Position();
      const changes = await editSquares(position, new Square(2, 5), new Square(3, 3));
      expect(changes).toEqual([{ move: { from: new Square(2, 5), to: new Square(3, 3) } }]);
    });

    it("同じマスをダブルクリックすると駒を反転する", async () => {
      const wrapper = mountEditable(new Position());
      const squares = wrapper.find(".board.operation").findAll("div");
      const square = new Square(2, 5);
      await squares[square.index].trigger("click");
      await squares[square.index].trigger("click");
      await squares[square.index].trigger("dblclick");
      expect(wrapper.emitted("edit")).toEqual([[[{ rotate: square }]]]);
    });

    it("異なるマスを素早くタップして発生した dblclick では反転しない", async () => {
      const wrapper = mountEditable(new Position());
      const squares = wrapper.find(".board.operation").findAll("div");
      const from = new Square(2, 5);
      // 移動先に駒があるマスを選ぶ（emit 後も props の局面は変化しないため）。
      const to = new Square(1, 1);
      await squares[from.index].trigger("click");
      await squares[to.index].trigger("click");
      await squares[to.index].trigger("dblclick");
      expect(wrapper.emitted("edit")).toEqual([[[{ move: { from, to } }]]]);
    });

    it("右クリックでは直前のクリックに関係なく駒を反転する", async () => {
      const wrapper = mountEditable(new Position());
      const squares = wrapper.find(".board.operation").findAll("div");
      const square = new Square(2, 5);
      await squares[square.index].trigger("contextmenu");
      expect(wrapper.emitted("edit")).toEqual([[[{ rotate: square }]]]);
    });
  });

  describe("移動可能なマスの表示", () => {
    const mountMovable = (position: ImmutablePosition, highlightMovableSquares: boolean) =>
      shallowMount(BoardView, {
        props: {
          boardImageType: BoardImageType.LIGHT,
          pieceStandImageType: PieceStandImageType.STANDARD,
          pieceImageUrlTemplate: "./piece/hitomoji/${piece}.png",
          kingPieceType: KingPieceType.GYOKU_AND_OSHO,
          boardLabelType: BoardLabelType.STANDARD,
          maxSize: new RectSize(800, 600),
          position,
          allowMove: true,
          highlightMovableSquares,
        },
      });
    const clickSquare = async (wrapper: ReturnType<typeof mountMovable>, square: Square) => {
      const squares = wrapper.find(".board.operation").findAll("div");
      await squares[square.index].trigger("click");
    };

    it("盤上の駒を選択すると移動可能なマスが表示される", async () => {
      const wrapper = mountMovable(new Position(), true);
      expect(wrapper.findAll(".movable-marker")).toHaveLength(0);
      // 1五の飛車は 1四・1三・1二 (歩を取る) へ移動できる。
      await clickSquare(wrapper, new Square(1, 5));
      expect(wrapper.findAll(".movable-marker")).toHaveLength(3);
      // 選択したマスがハイライトされる。
      const selected = wrapper.findAll(".board .highlight.selected");
      expect(selected).toHaveLength(1);
      expect(selected[0].attributes("style")).toBe(
        wrapper
          .find(".board:not(.operation)")
          .findAll(".highlight")
          [new Square(1, 5).index].attributes("style"),
      );
      // 5四の歩は 5三 へのみ移動できる。
      await clickSquare(wrapper, new Square(5, 4));
      expect(wrapper.findAll(".movable-marker")).toHaveLength(1);
    });

    it("相手の駒を選択しても表示されない", async () => {
      const wrapper = mountMovable(new Position(), true);
      await clickSquare(wrapper, new Square(5, 1));
      expect(wrapper.findAll(".movable-marker")).toHaveLength(0);
    });

    it("王手放置となるマスは除外される", async () => {
      // 5四の金は5一の飛車に釘付けにされているため 5三 へのみ移動できる。
      const position = Position.newBySFEN("r4/5/5/G4/K4 b - 1") as Position;
      const wrapper = mountMovable(position, true);
      await clickSquare(wrapper, new Square(5, 4));
      expect(wrapper.findAll(".movable-marker")).toHaveLength(1);
    });

    it("持ち駒を選択すると打てるマスが表示される（二歩と行き所のない駒を除外）", async () => {
      const position = Position.newBySFEN("4k/5/5/5/P3K b P 1") as Position;
      const wrapper = mountMovable(position, true);
      // 先手の駒台: タッチ領域 + 歩のポインター
      const pointers = wrapper.findAll(".hand.operation")[0].findAll("div");
      await pointers[1].trigger("click");
      // 5筋は二歩、1段目は行き所なし、1五は玉がいるため除外。
      // 4筋 × 4段 - 1 = 15
      expect(wrapper.findAll(".movable-marker")).toHaveLength(15);
      // 盤上のマスではなく駒台の歩がハイライトされる。
      expect(wrapper.findAll(".board .highlight.selected")).toHaveLength(0);
      expect(wrapper.findAll(".hand .highlight.selected")).toHaveLength(1);
    });

    it("設定がオフの場合は表示されない", async () => {
      const wrapper = mountMovable(new Position(), false);
      await clickSquare(wrapper, new Square(1, 5));
      expect(wrapper.findAll(".movable-marker")).toHaveLength(0);
    });
  });

  it("customColor", () => {
    const wrapper = shallowMount(BoardView, {
      props: {
        boardImageType: BoardImageType.CUSTOM_COLOR,
        customBoardColor: "#123456",
        pieceStandImageType: PieceStandImageType.CUSTOM_COLOR,
        customPieceStandColor: "#abcdef",
        pieceImageUrlTemplate: "./piece/hitomoji/${piece}.png",
        kingPieceType: KingPieceType.GYOKU_AND_OSHO,
        boardLabelType: BoardLabelType.STANDARD,
        maxSize: new RectSize(800, 600),
        position: new Position(),
      },
    });
    expect(wrapper.find(".board-background").attributes("style")).toContain(
      "background-color: rgb(18, 52, 86)",
    );
    const hands = wrapper.findAll(".hand-background");
    expect(hands).toHaveLength(2);
    for (const hand of hands) {
      expect(hand.attributes("style")).toContain("background-color: rgb(171, 205, 239)");
    }
  });
});
