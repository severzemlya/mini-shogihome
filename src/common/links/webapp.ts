import {
  getBlackPlayerNamePreferShort,
  getWhitePlayerNamePreferShort,
  ImmutableRecord,
} from "tsshogi";

// mini-shogihome: 本家の Web 版 (analysis.shogihome.com) は 9×9 専用のため、5五将棋の棋譜を渡しても
// 正しく表示できない。共有リンクは Mini ShogiHome の Web 版 (npm run build で生成) の URL を
// baseURL として受け取り、その URL に対して生成する。

/** Web 版で棋譜を開く URL を生成する。 */
export function webAppURL(baseURL: string, record?: ImmutableRecord) {
  if (!record) {
    return baseURL;
  }
  const [usen, branch] = record.usen;
  const ply = record.current.ply;
  const bname = encodeURIComponent(getBlackPlayerNamePreferShort(record.metadata) || "");
  const wname = encodeURIComponent(getWhitePlayerNamePreferShort(record.metadata) || "");
  return `${baseURL}?usen=${usen}&branch=${branch || 0}&ply=${ply || 0}&bname=${bname}&wname=${wname}`;
}

/** モバイル版の Web 版で棋譜を開く URL を生成する。 */
export function mobileWebAppURL(baseURL: string, record?: ImmutableRecord) {
  if (!record) {
    return baseURL + "?mobile";
  }
  return `${webAppURL(baseURL, record)}&mobile`;
}
