// テスト用の偽の WebAssembly エンジン (純粋な JavaScript)。
//
// specs/wasm-engine-abi.md のモジュールのインターフェースだけを備え、
// usi / isready / go に最小限の応答を返す。仮想ファイルシステム (FS) は
// dataFiles の書き込みを受け付けるだけのメモリ上の実装である。
// fake.wasm は中身の無いダミーだが、Emscripten の出力と同じく options.locateFile で
// 場所を求めて読み込み、WebAssembly のマジックナンバーを確かめる。
// (ホスト側の locateFile が正しい場所を返すことを、実物のエンジン無しで確かめるため)
async function loadWasm(options) {
  if (typeof options?.locateFile !== "function") {
    throw new Error("locateFile is not given");
  }
  const location = options.locateFile("fake.wasm");
  const fs = await import("node:fs");
  const file = location.startsWith("file:") ? new URL(location) : location;
  const data = fs.readFileSync(file);
  if (data.length < 4 || data[0] !== 0 || data.toString("latin1", 1, 4) !== "asm") {
    throw new Error(`fake.wasm is broken: ${location}`);
  }
  return data;
}

export default async function createEngine(options) {
  await loadWasm(options);
  const listeners = [];
  let position = "";
  const files = new Map();
  const dirs = new Set(["/"]);
  const emit = (line) => {
    for (const listener of listeners) {
      listener(line);
    }
  };
  const FS = {
    mkdir(path) {
      if (dirs.has(path)) {
        throw new Error(`EEXIST: ${path}`);
      }
      dirs.add(path);
    },
    writeFile(path, data) {
      const dir = path.substring(0, path.lastIndexOf("/")) || "/";
      if (!dirs.has(dir)) {
        throw new Error(`ENOENT: ${dir}`);
      }
      files.set(path, data);
    },
  };
  return {
    FS,
    postMessage(command) {
      // 応答はエンジンのスレッドから届く想定なので、同期的には返さない。
      setTimeout(() => {
        if (command === "usi") {
          emit("id name Fake");
          emit("id author ShogiHome Test");
          emit("option name Threads type spin default 1 min 1 max 4");
          emit("option name MaxDepth type spin default 64 min 1 max 64");
          emit("usiok");
        } else if (command === "isready") {
          if (!files.has("/eval.bin")) {
            options?.printErr?.("eval.bin is not loaded");
            return;
          }
          emit("readyok");
        } else if (command.startsWith("position ")) {
          position = command;
        } else if (command.startsWith("go")) {
          // 5五将棋の初期局面では合法手 (先手の 5四歩→5三歩) を、それ以外では投了を返す。
          emit(position === "position startpos" ? "bestmove 5d5c" : "bestmove resign");
        }
      }, 0);
    },
    addMessageListener(listener) {
      listeners.push(listener);
    },
    removeMessageListener(listener) {
      const index = listeners.indexOf(listener);
      if (index >= 0) {
        listeners.splice(index, 1);
      }
    },
    terminate() {
      listeners.length = 0;
    },
  };
}
