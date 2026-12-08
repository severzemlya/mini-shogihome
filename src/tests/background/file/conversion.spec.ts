import { convertRecordFiles } from "@/background/file/conversion.js";
import { RecordFileFormat } from "@/common/file/record.js";
import {
  DestinationType,
  FileNameConflictAction,
  SourceType,
  defaultBatchConversionSettings,
} from "@/common/settings/conversion.js";
import fs from "node:fs";
import path from "node:path";
import { listFiles } from "@/background/helpers/file.js";
import { defaultAppSettings } from "@/common/settings/app.js";
import { saveAppSettings } from "@/background/settings.js";
import { getTempPathForTesting } from "@/background/proc/env.js";

const tmpdir = path.join(getTempPathForTesting(), "conversion");

describe("conversion", () => {
  it("individual", async () => {
    const testCases = [
      {
        sourceFormats: [
          RecordFileFormat.KIF,
          RecordFileFormat.KIFU,
          RecordFileFormat.KI2,
          RecordFileFormat.KI2U,
          RecordFileFormat.CSA,
        ],
        subdirectories: true,
        destination: "all-to-csa/with-subdir",
        destinationFormat: RecordFileFormat.CSA,
        createSubdirectories: true,
        fileNameConflictAction: FileNameConflictAction.OVERWRITE,
        expectedReport: {
          successTotal: 8,
          success: {
            ".kif": 4,
            ".kifu": 1,
            ".ki2": 1,
            ".ki2u": 1,
            ".csa": 1,
          },
          failedTotal: 0,
          failed: {},
          skippedTotal: 0,
          skipped: {},
        },
        expectedFiles: [
          "csa-sjis.csa",
          "ki2-sjis.csa",
          "ki2u-utf8.csa",
          "kif-sjis.csa",
          "kifu-utf8.csa",
          "sub01/kif-sjis.csa",
          "sub01/sub0101/kif-sjis.csa",
          "sub02/kif-sjis.csa",
        ],
      },
      {
        sourceFormats: [
          RecordFileFormat.KIF,
          RecordFileFormat.KIFU,
          RecordFileFormat.KI2,
          RecordFileFormat.KI2U,
          RecordFileFormat.CSA,
        ],
        subdirectories: false,
        destination: "all-to-csa/without-subdir",
        destinationFormat: RecordFileFormat.CSA,
        createSubdirectories: true,
        fileNameConflictAction: FileNameConflictAction.OVERWRITE,
        expectedReport: {
          successTotal: 5,
          success: {
            ".kif": 1,
            ".kifu": 1,
            ".ki2": 1,
            ".ki2u": 1,
            ".csa": 1,
          },
          failedTotal: 0,
          failed: {},
          skippedTotal: 0,
          skipped: {},
        },
        expectedFiles: [
          "csa-sjis.csa",
          "ki2-sjis.csa",
          "ki2u-utf8.csa",
          "kif-sjis.csa",
          "kifu-utf8.csa",
        ],
      },
      {
        sourceFormats: [
          RecordFileFormat.KIF,
          RecordFileFormat.KIFU,
          RecordFileFormat.KI2,
          RecordFileFormat.KI2U,
          RecordFileFormat.CSA,
        ],
        subdirectories: true,
        destination: "all-to-csa/not-create-subdir",
        destinationFormat: RecordFileFormat.CSA,
        createSubdirectories: false,
        fileNameConflictAction: FileNameConflictAction.NUMBER_SUFFIX,
        expectedReport: {
          successTotal: 8,
          success: {
            ".kif": 4,
            ".kifu": 1,
            ".ki2": 1,
            ".ki2u": 1,
            ".csa": 1,
          },
          failedTotal: 0,
          failed: {},
          skippedTotal: 0,
          skipped: {},
        },
        expectedFiles: [
          "csa-sjis.csa",
          "ki2-sjis.csa",
          "ki2u-utf8.csa",
          "kif-sjis-2.csa",
          "kif-sjis-3.csa",
          "kif-sjis-4.csa",
          "kif-sjis.csa",
          "kifu-utf8.csa",
        ],
      },
      {
        sourceFormats: [
          RecordFileFormat.KIF,
          RecordFileFormat.KIFU,
          RecordFileFormat.KI2,
          RecordFileFormat.KI2U,
          RecordFileFormat.CSA,
        ],
        subdirectories: false,
        destination: "all-to-csa/v3",
        destinationFormat: RecordFileFormat.CSA,
        csaV3: true,
        createSubdirectories: true,
        fileNameConflictAction: FileNameConflictAction.OVERWRITE,
        expectedReport: {
          successTotal: 5,
          success: {
            ".kif": 1,
            ".kifu": 1,
            ".ki2": 1,
            ".ki2u": 1,
            ".csa": 1,
          },
          failedTotal: 0,
          failed: {},
          skippedTotal: 0,
          skipped: {},
        },
        expectedFiles: [
          "csa-sjis.csa",
          "ki2-sjis.csa",
          "ki2u-utf8.csa",
          "kif-sjis.csa",
          "kifu-utf8.csa",
        ],
      },
      {
        sourceFormats: [RecordFileFormat.CSA],
        subdirectories: false,
        destination: "csa-to-ki2",
        destinationFormat: RecordFileFormat.KI2,
        createSubdirectories: true,
        fileNameConflictAction: FileNameConflictAction.OVERWRITE,
        expectedReport: {
          successTotal: 1,
          success: { ".csa": 1 },
          failedTotal: 0,
          failed: {},
          skippedTotal: 0,
          skipped: {},
        },
        expectedFiles: ["csa-sjis.ki2"],
      },
      {
        sourceFormats: [RecordFileFormat.CSA],
        subdirectories: false,
        destination: "csa-to-ki2-utf8",
        destinationFormat: RecordFileFormat.KI2,
        useUTF8ForKifAndKi2: true,
        createSubdirectories: true,
        fileNameConflictAction: FileNameConflictAction.OVERWRITE,
        expectedReport: {
          successTotal: 1,
          success: { ".csa": 1 },
          failedTotal: 0,
          failed: {},
          skippedTotal: 0,
          skipped: {},
        },
        expectedFiles: ["csa-sjis.ki2"],
      },
      {
        sourceFormats: [RecordFileFormat.KI2U],
        subdirectories: false,
        destination: "ki2u-to-kifu/overwrite",
        destinationFormat: RecordFileFormat.KIFU,
        createSubdirectories: true,
        fileNameConflictAction: FileNameConflictAction.OVERWRITE,
        repeat: 2,
        expectedReport: {
          successTotal: 1,
          success: { ".ki2u": 1 },
          failedTotal: 0,
          failed: {},
          skippedTotal: 0,
          skipped: {},
        },
        expectedFiles: ["ki2u-utf8.kifu"],
      },
      {
        sourceFormats: [RecordFileFormat.KI2U],
        subdirectories: false,
        destination: "ki2u-to-kifu/number-suffix",
        destinationFormat: RecordFileFormat.KIFU,
        createSubdirectories: true,
        fileNameConflictAction: FileNameConflictAction.NUMBER_SUFFIX,
        repeat: 2,
        expectedReport: {
          successTotal: 1,
          success: { ".ki2u": 1 },
          failedTotal: 0,
          failed: {},
          skippedTotal: 0,
          skipped: {},
        },
        expectedFiles: ["ki2u-utf8-2.kifu", "ki2u-utf8-3.kifu", "ki2u-utf8.kifu"],
      },
      {
        sourceFormats: [RecordFileFormat.KI2U],
        subdirectories: false,
        destination: "ki2u-to-kifu/skip",
        destinationFormat: RecordFileFormat.KIFU,
        createSubdirectories: true,
        fileNameConflictAction: FileNameConflictAction.SKIP,
        repeat: 1,
        expectedReport: [
          {
            successTotal: 1,
            success: { ".ki2u": 1 },
            failedTotal: 0,
            failed: {},
            skippedTotal: 0,
            skipped: {},
          },
          {
            successTotal: 0,
            success: {},
            failedTotal: 0,
            failed: {},
            skippedTotal: 1,
            skipped: { ".ki2u": 1 },
          },
        ],
        expectedFiles: ["ki2u-utf8.kifu"],
      },
    ];
    for (const testCase of testCases) {
      await saveAppSettings({
        ...defaultAppSettings(),
        returnCode: "\n",
        useCSAV3: !!testCase.csaV3,
        useUTF8ForKifAndKi2: !!testCase.useUTF8ForKifAndKi2,
      });
      const destinationFullPath = path.join(tmpdir, testCase.destination);
      for (let i = 0; i < 1 + (testCase.repeat || 0); i++) {
        const result = await convertRecordFiles({
          ...defaultBatchConversionSettings(),
          sourceType: SourceType.DIRECTORY,
          source: "src/tests/testdata/conversion/input",
          sourceFormats: testCase.sourceFormats,
          subdirectories: testCase.subdirectories,
          destinationType: DestinationType.DIRECTORY,
          destination: destinationFullPath,
          createSubdirectories: testCase.createSubdirectories,
          destinationFormat: testCase.destinationFormat,
          fileNameConflictAction: testCase.fileNameConflictAction,
        });
        expect(result).toStrictEqual(
          testCase.expectedReport instanceof Array
            ? testCase.expectedReport[i]
            : testCase.expectedReport,
        );
      }
      const expectedFullPath = testCase.expectedFiles.map((f) => path.join(destinationFullPath, f));
      const actualFilePaths = (await listFiles(destinationFullPath, Infinity)).sort();
      expect(actualFilePaths).toStrictEqual(expectedFullPath);
      for (const filePath of actualFilePaths) {
        const relPath = path.relative(tmpdir, filePath);
        const expectedFilePath = path.join("src/tests/testdata/conversion/output", relPath);
        const actual = fs.readFileSync(filePath);
        const expected = fs.readFileSync(expectedFilePath);
        expect(actual).toStrictEqual(expected);
      }
    }
  });

  it("merge", async () => {
    const testCases = [
      {
        appSettings: {
          ...defaultAppSettings(),
          enableUSIFileStartpos: true,
        },
        destination: "all.sfen",
        enableUSIResign: false,
        expected: [
          "startpos moves 2e3d 3a2b 3d4c 1b1c 4c3d 4a1d 3e4d 2a3b 4d5c 2b2c 3d2e 1d2e 1e2e 3b3c B*4b",
          "startpos moves 2e3d 3a2b 3d4c 1b1c 4c3d 4a1d 3e4d 2a3b 5d5c 5a4a 4e5d 1d2c 3d5b 4a2a 1e3e",
          "startpos moves 2e3d 4a3b 1e2e 3a2b 3e4d 5a4a",
          "startpos moves 2e3d 4a3b 1e2e 3a2b 3e4d 5a4a",
          "startpos moves 2e3d 4a5b 1e2e 2a2b 3e4d 3a3b 2e2d 5b3d 2d3d 3b2a 4e3e 2b2c B*1e 5a4a",
          "startpos moves 2e4c 3a3b 4c2e 3b3c 2e4c 2a2b 3e3d 3c2d 1e3e 2d3e+ 4e3e 2b3b",
          "startpos moves 2e4c 3a3b 4c3d 3b2c 3d4c 2c1d 4c2a+ 1a2a G*4b B*3c 3e4d 3c1e+",
          "startpos moves 3e4d 3a2b 2e3d 1b1c 4d5c 1c1d 1e3e 2b3c 3d4c 2a2b 5c4d 3c4d 4e4d 4a2c S*4b S*2d 3e3d 2c3d 4c3d 5a2a",
          "startpos moves 4e4d 3a2b 4d3d 4a3b 3d4c 2b1c 4c3b 2a3b B*4d G*3c 2e3d 3c4d 3e4d 1a2a 1e2e 1c2b 4d4c 3b3c 2e3e",
        ],
      },
      {
        appSettings: {
          ...defaultAppSettings(),
          enableUSIFileStartpos: true,
        },
        destination: "all-noStartpos-resign.sfen",
        enableUSIResign: true,
        expected: [
          "startpos moves 2e3d 3a2b 3d4c 1b1c 4c3d 4a1d 3e4d 2a3b 4d5c 2b2c 3d2e 1d2e 1e2e 3b3c B*4b",
          "startpos moves 2e3d 3a2b 3d4c 1b1c 4c3d 4a1d 3e4d 2a3b 5d5c 5a4a 4e5d 1d2c 3d5b 4a2a 1e3e",
          "startpos moves 2e3d 4a3b 1e2e 3a2b 3e4d 5a4a resign",
          "startpos moves 2e3d 4a3b 1e2e 3a2b 3e4d 5a4a resign",
          "startpos moves 2e3d 4a5b 1e2e 2a2b 3e4d 3a3b 2e2d 5b3d 2d3d 3b2a 4e3e 2b2c B*1e 5a4a",
          "startpos moves 2e4c 3a3b 4c2e 3b3c 2e4c 2a2b 3e3d 3c2d 1e3e 2d3e+ 4e3e 2b3b",
          "startpos moves 2e4c 3a3b 4c3d 3b2c 3d4c 2c1d 4c2a+ 1a2a G*4b B*3c 3e4d 3c1e+",
          "startpos moves 3e4d 3a2b 2e3d 1b1c 4d5c 1c1d 1e3e 2b3c 3d4c 2a2b 5c4d 3c4d 4e4d 4a2c S*4b S*2d 3e3d 2c3d 4c3d 5a2a",
          "startpos moves 4e4d 3a2b 4d3d 4a3b 3d4c 2b1c 4c3b 2a3b B*4d G*3c 2e3d 3c4d 3e4d 1a2a 1e2e 1c2b 4d4c 3b3c 2e3e",
        ],
      },
      {
        // 既定では 5五将棋の初期局面も SFEN で明示する (startpos は他のソフトウェアでは本将棋の平手になる)
        appSettings: defaultAppSettings(),
        destination: "all-noStartpos-resign.sfen",
        enableUSIResign: false,
        expected: [
          "sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 2e3d 3a2b 3d4c 1b1c 4c3d 4a1d 3e4d 2a3b 4d5c 2b2c 3d2e 1d2e 1e2e 3b3c B*4b",
          "sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 2e3d 3a2b 3d4c 1b1c 4c3d 4a1d 3e4d 2a3b 5d5c 5a4a 4e5d 1d2c 3d5b 4a2a 1e3e",
          "sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 2e3d 4a3b 1e2e 3a2b 3e4d 5a4a",
          "sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 2e3d 4a3b 1e2e 3a2b 3e4d 5a4a",
          "sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 2e3d 4a5b 1e2e 2a2b 3e4d 3a3b 2e2d 5b3d 2d3d 3b2a 4e3e 2b2c B*1e 5a4a",
          "sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 2e4c 3a3b 4c2e 3b3c 2e4c 2a2b 3e3d 3c2d 1e3e 2d3e+ 4e3e 2b3b",
          "sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 2e4c 3a3b 4c3d 3b2c 3d4c 2c1d 4c2a+ 1a2a G*4b B*3c 3e4d 3c1e+",
          "sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 3e4d 3a2b 2e3d 1b1c 4d5c 1c1d 1e3e 2b3c 3d4c 2a2b 5c4d 3c4d 4e4d 4a2c S*4b S*2d 3e3d 2c3d 4c3d 5a2a",
          "sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 4e4d 3a2b 4d3d 4a3b 3d4c 2b1c 4c3b 2a3b B*4d G*3c 2e3d 3c4d 3e4d 1a2a 1e2e 1c2b 4d4c 3b3c 2e3e",
        ],
      },
    ];
    for (const testCase of testCases) {
      await saveAppSettings(testCase.appSettings);
      const destinationFullPath = path.join(tmpdir, testCase.destination);
      const result = await convertRecordFiles({
        ...defaultBatchConversionSettings(),
        sourceType: SourceType.DIRECTORY,
        source: "src/tests/testdata/conversion/input",
        sourceFormats: [
          RecordFileFormat.KIF,
          RecordFileFormat.KIFU,
          RecordFileFormat.KI2,
          RecordFileFormat.KI2U,
          RecordFileFormat.CSA,
        ],
        subdirectories: true,
        destinationType: DestinationType.SINGLE_FILE,
        singleFileDestination: destinationFullPath,
        enableUSIResign: testCase.enableUSIResign,
      });
      expect(result).toStrictEqual({
        successTotal: 8,
        success: {
          ".kif": 4,
          ".kifu": 1,
          ".ki2": 1,
          ".ki2u": 1,
          ".csa": 1,
        },
        failedTotal: 0,
        failed: {},
        skippedTotal: 0,
        skipped: {},
      });
      const list = new TextDecoder()
        .decode(fs.readFileSync(destinationFullPath))
        .trimEnd()
        .split(/\r?\n/)
        .sort();
      expect(list).toStrictEqual(testCase.expected);
    }
  });

  it("division", async () => {
    await saveAppSettings(defaultAppSettings());
    const destinationFullPath = path.join(tmpdir, "sfen-to-ki2");
    const result = await convertRecordFiles({
      ...defaultBatchConversionSettings(),
      sourceType: SourceType.SINGLE_FILE,
      singleFileSource: "src/tests/testdata/conversion/division-input.sfen",
      destinationType: DestinationType.SINGLE_FILE, // 入力が単一ファイルの場合は無効
      destination: destinationFullPath,
      destinationFormat: RecordFileFormat.KI2U,
    });
    expect(result).toStrictEqual({
      successTotal: 3,
      success: {},
      failedTotal: 0,
      failed: {},
      skippedTotal: 0,
      skipped: {},
    });
    const actualFilePaths = (await listFiles(destinationFullPath, Infinity)).sort();
    const expectedFileNames = ["record_000001.ki2u", "record_000002.ki2u", "record_000003.ki2u"];
    expect(actualFilePaths).toStrictEqual(
      expectedFileNames.map((f) => path.join(destinationFullPath, f)),
    );
    for (const fileName of expectedFileNames) {
      const expected = fs.readFileSync(
        path.join("src/tests/testdata/conversion/output/sfen-to-ki2", fileName),
        "utf-8",
      );
      const actual = fs.readFileSync(path.join(destinationFullPath, fileName), "utf-8");
      expect(actual).toStrictEqual(expected);
    }
  });
});

// 出力先の親ディレクトリが存在しなくても変換できること。
// (他のテストが先に作ったディレクトリに依存しないよう、テストごとに新しい場所を使う)
describe("conversion/destinationDirectory", () => {
  it("merge: 出力ファイルの親ディレクトリを作る", async () => {
    await saveAppSettings(defaultAppSettings());
    const destination = path.join(tmpdir, "new-parent", "nested", "all.sfen");
    expect(fs.existsSync(path.dirname(destination))).toBeFalsy();
    const result = await convertRecordFiles({
      ...defaultBatchConversionSettings(),
      sourceType: SourceType.DIRECTORY,
      source: "src/tests/testdata/conversion/input",
      sourceFormats: [RecordFileFormat.KIFU],
      subdirectories: false,
      destinationType: DestinationType.SINGLE_FILE,
      singleFileDestination: destination,
    });
    expect(result.successTotal).toBe(1);
    expect(result.failedTotal).toBe(0);
    expect(new TextDecoder().decode(fs.readFileSync(destination)).trimEnd()).toBe(
      "sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 4e4d 3a2b 4d3d 4a3b 3d4c 2b1c 4c3b 2a3b B*4d G*3c 2e3d 3c4d 3e4d 1a2a 1e2e 1c2b 4d4c 3b3c 2e3e",
    );
  });

  it("division: 何階層も作る必要がある出力先でも全ての行を読む", async () => {
    await saveAppSettings(defaultAppSettings());
    const destination = path.join(tmpdir, "new-division", "a", "b", "c");
    expect(fs.existsSync(path.join(tmpdir, "new-division"))).toBeFalsy();
    const result = await convertRecordFiles({
      ...defaultBatchConversionSettings(),
      sourceType: SourceType.SINGLE_FILE,
      singleFileSource: "src/tests/testdata/conversion/division-input.sfen",
      destination,
      destinationFormat: RecordFileFormat.KI2U,
    });
    expect(result.successTotal).toBe(3);
    expect(result.failedTotal).toBe(0);
    expect((await listFiles(destination, Infinity)).length).toBe(3);
  });

  // 解釈できない手を含む行は、途中までの棋譜として黙って出力せずに失敗として数える。
  it("division: 9x9 の指し手を含む行は失敗になる", async () => {
    await saveAppSettings(defaultAppSettings());
    const source = path.join(tmpdir, "invalid-division-input.sfen");
    fs.mkdirSync(tmpdir, { recursive: true });
    fs.writeFileSync(
      source,
      "position startpos moves 7g7f 3c3d\nposition startpos moves 2e3d 4a3b\n",
    );
    const destination = path.join(tmpdir, "invalid-division");
    const result = await convertRecordFiles({
      ...defaultBatchConversionSettings(),
      sourceType: SourceType.SINGLE_FILE,
      singleFileSource: source,
      destination,
      destinationFormat: RecordFileFormat.KI2U,
    });
    expect(result.successTotal).toBe(1);
    expect(result.failedTotal).toBe(1);
    expect(await listFiles(destination, Infinity)).toEqual([
      path.join(destination, "record_000002.ki2u"),
    ]);
  });
});
