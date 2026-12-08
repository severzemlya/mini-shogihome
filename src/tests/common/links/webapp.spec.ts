import { mobileWebAppURL, webAppURL } from "@/common/links/webapp.js";
import { Record, RecordMetadataKey } from "tsshogi";
import { LINE1 } from "@/tests/mock/minishogi.js";

const baseURL = "https://example.com/mini-shogihome/";
const usen = "~0.4x60524sm15i4o01a23wq0iq3s60e4.";

function newRecord(): Record {
  const record = Record.newByUSI(`position startpos moves ${LINE1.join(" ")}`) as Record;
  record.metadata.setStandardMetadata(RecordMetadataKey.BLACK_NAME, "bbb");
  record.metadata.setStandardMetadata(RecordMetadataKey.WHITE_NAME, "www");
  record.goto(6);
  return record;
}

describe("webapp", () => {
  it("usen", () => {
    // テストで使用する USEN が 5五将棋の棋譜として往復できることを確認する。
    const record = Record.newByUSEN(usen, 0, LINE1.length) as Record;
    expect(record).toBeInstanceOf(Record);
    expect(record.usi).toBe(`position startpos moves ${LINE1.join(" ")}`);
  });

  it("webAppURL/noRecord", () => {
    expect(webAppURL(baseURL)).toBe("https://example.com/mini-shogihome/");
  });

  it("webAppURL/withRecord", () => {
    expect(webAppURL(baseURL, newRecord())).toBe(
      `https://example.com/mini-shogihome/?usen=${usen}&branch=0&ply=6&bname=bbb&wname=www`,
    );
  });

  it("mobileWebAppURL/noRecord", () => {
    expect(mobileWebAppURL(baseURL)).toBe("https://example.com/mini-shogihome/?mobile");
  });

  it("mobileWebAppURL/withRecord", () => {
    expect(mobileWebAppURL(baseURL, newRecord())).toBe(
      `https://example.com/mini-shogihome/?usen=${usen}&branch=0&ply=6&bname=bbb&wname=www&mobile`,
    );
  });
});
