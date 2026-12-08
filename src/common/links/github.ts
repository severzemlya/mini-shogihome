export const ghAccount = "sunfish-shogi";
export const ghRepository = "shogihome";
export const ghDomain = "github.com";
export const ghioDomain = `${ghAccount}.github.io`;
const howToUseTitle = "%E4%BD%BF%E3%81%84%E6%96%B9";
const fileNameTemplateTitle =
  "%E6%A3%8B%E8%AD%9C%E3%83%95%E3%82%A1%E3%82%A4%E3%83%AB%E5%90%8D%E3%83%86%E3%83%B3%E3%83%97%E3%83%AC%E3%83%BC%E3%83%88";
const maxPVLengthTitle =
  "%E8%AA%AD%E3%81%BF%E7%AD%8B%E8%A1%A8%E7%A4%BA%E6%89%8B%E6%95%B0%E3%81%AE%E5%88%B6%E9%99%90";
const disableHWASettingTitle =
  "HWA%E7%84%A1%E5%8A%B9%E5%8C%96%E3%82%AA%E3%83%97%E3%82%B7%E3%83%A7%E3%83%B3";
const qualityOfCsaProtocolTitle =
  "https://github.com/sunfish-shogi/shogihome/wiki/CSA%E3%83%97%E3%83%AD%E3%83%88%E3%82%B3%E3%83%AB%E3%81%AE%E5%AE%89%E5%AE%9A%E6%80%A7%E3%81%AB%E9%96%A2%E3%81%99%E3%82%8B%E8%A8%AD%E5%AE%9A";

export const websiteURL = `https://${ghioDomain}/${ghRepository}/`;
export const thirdPartyLicenseURL = `https://${ghioDomain}/${ghRepository}/third-party-licenses.html`;
export const wikiPageBaseURL = `https://${ghDomain}/${ghAccount}/${ghRepository}/wiki/`;
export const howToUseWikiPageURL = `${wikiPageBaseURL}${howToUseTitle}`;
export const fileNameTemplateWikiPageURL = `${wikiPageBaseURL}${fileNameTemplateTitle}`;
export const maxPVLengthSettingWikiPageURL = `${wikiPageBaseURL}${maxPVLengthTitle}`;
export const disableHWASettingWikiPageURL = `${wikiPageBaseURL}${disableHWASettingTitle}`;
export const qualityOfCsaProtocolSettingWikiPageURL = qualityOfCsaProtocolTitle;
export const licenseURL = `https://${ghDomain}/${ghAccount}/${ghRepository}/blob/main/LICENSE`;

// mini-shogihome: 更新の確認 (src/background/version.ts) とリリースページは、本家ではなく
// この fork のリポジトリを使う。本家 (本将棋版) のリリースを 5五将棋版の更新として通知しないため。
export const releaseGhAccount = "severzemlya";
export const releaseGhRepository = "mini-shogihome";
export const releaseGhioDomain = `${releaseGhAccount}.github.io`;

/** GitHub のリリースページの URL */
export function releasePageURL(tag: string): string {
  return `https://${ghDomain}/${releaseGhAccount}/${releaseGhRepository}/releases/tag/${encodeURIComponent(tag)}`;
}
