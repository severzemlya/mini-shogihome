import { appName, userAgentProduct } from "@/common/app.js";
import {
  basicEngineName,
  ES_BASIC_ENGINE_RANDOM,
  ES_BASIC_ENGINE_RANGING_ROOK_V1,
  ES_BASIC_ENGINE_STATIC_ROOK_V1,
} from "@/common/uri.js";

describe("uri", () => {
  it("appName", () => {
    expect(appName).toBe("Mini ShogiHome");
    expect(userAgentProduct).toBe("MiniShogiHome");
  });

  it("basicEngineName", () => {
    expect(basicEngineName(ES_BASIC_ENGINE_STATIC_ROOK_V1)).toBe("Mini ShogiHome AI Lv.2");
    expect(basicEngineName(ES_BASIC_ENGINE_RANGING_ROOK_V1)).toBe("Mini ShogiHome AI Lv.1");
    expect(basicEngineName(ES_BASIC_ENGINE_RANDOM)).toBe("Mini ShogiHome ランダムプレイヤー");
    expect(basicEngineName("es://basic-engine/unknown")).toBe("unknown");
  });
});
