import { createStore } from "@/renderer/store/index.js";
import { Move } from "tsshogi";

describe("store/webapp", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("withUSENParam", () => {
    vi.stubGlobal("window", {
      location: {
        toString: () =>
          "http://localhost/?usen=~0.4x60524sm15i4o0.&branch=0&ply=2&bname=bbb&wname=www",
      },
    });
    const store = createStore();
    expect(store.isRecordFileUnsaved).toBeFalsy();
    expect(store.record.getUSI({ allMoves: true })).toBe(
      "position startpos moves 4e4d 2a2b 3e3d 1b1c 2e1d",
    );
    expect(store.record.moves).toHaveLength(6);
    expect(store.record.current.ply).toBe(2);
  });

  it("pcWeb/withoutLocalStorage", () => {
    vi.stubGlobal("window", {
      location: {
        toString: () => "http://localhost/",
      },
      history: {
        replaceState: vi.fn(),
      },
    });
    const store = createStore();
    store.doMove(store.record.position.createMoveByUSI("5d5c") as Move);
    const store2 = createStore();
    expect(store2.record.getUSI({ allMoves: true })).toBe("position startpos");
  });

  it("mobileWeb/localStorage", () => {
    vi.stubGlobal("window", {
      location: {
        toString: () => "http://localhost/?mobile",
      },
      history: {
        replaceState: vi.fn(),
      },
    });
    const store = createStore();
    store.doMove(store.record.position.createMoveByUSI("5d5c") as Move);
    const store2 = createStore();
    expect(store2.record.getUSI({ allMoves: true })).toBe("position startpos moves 5d5c");
  });
});
