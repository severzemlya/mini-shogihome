// テスト用の偽の WebAssembly エンジン (純粋な JavaScript)。
//
// specs/wasm-engine-abi.md のモジュールのインターフェースだけを備え、
// usi / isready / go に最小限の応答を返す。仮想ファイルシステム (FS) は
// dataFiles の書き込みを受け付けるだけのメモリ上の実装である。
// fake.wasm は配信物の一部として扱うためのダミーで、読み込まない。
export default async function createEngine(options) {
  const listeners = [];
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
          emit("option name MaxDepth type spin default 64 min 1 max 64");
          emit("usiok");
        } else if (command === "isready") {
          if (!files.has("/eval.bin")) {
            options?.printErr?.("eval.bin is not loaded");
            return;
          }
          emit("readyok");
        } else if (command.startsWith("go")) {
          emit("bestmove resign");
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
