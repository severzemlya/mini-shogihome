import fs from "node:fs";
import path from "node:path";
import { appName, userAgentProduct } from "@/common/app.js";

describe("common/app", () => {
  it("userAgentProduct", () => {
    expect(appName).toBe("Mini ShogiHome");
    expect(userAgentProduct).toBe("MiniShogiHome");
  });

  // 補助ウィンドウ (モニター・レイアウトマネージャー) はスクリプトでタイトルを設定しないため、
  // HTML の <title> がそのままウィンドウタイトルになる。
  it.each([
    ["index.html", ""],
    ["prompt.html", " Prompt"],
    ["monitor.html", " Monitor"],
    ["layout-manager.html", " Layout Manager"],
  ])("html title: %s", (file, suffix) => {
    const html = fs.readFileSync(path.join(process.cwd(), file), "utf-8");
    expect(html).toContain(`<title>${appName}${suffix}</title>`);
    expect(html).toMatch(new RegExp(`but ${appName} doesn't work properly`));
    expect(html).not.toMatch(/[^ ]ShogiHome|^ShogiHome/m);
  });
});
