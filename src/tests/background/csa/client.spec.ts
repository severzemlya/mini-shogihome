import { Client } from "@/background/csa/client.js";
import { Socket } from "@/background/csa/socket.js";
import { CSAGameResult, CSASpecialMove } from "@/common/game/csa.js";
import { Color } from "tsshogi";
import * as log4js from "log4js";
import { csaServerSettings } from "@/tests/mock/csa.js";
import { MockedClass } from "vitest";

vi.mock("@/background/csa/socket.js");

const mockSocket = Socket as MockedClass<typeof Socket>;

const mockGameSummary = [
  "BEGIN Game_Summary",
  "Protocol_Version:1.2",
  "Protocol_Mode:Server",
  "Format:Shogi 1.0",
  "Declaration:Jishogi 1.1",
  "Game_ID:20150505-CSA25-3-5-7",
  "Name+:TANUKI",
  "Name-:KITSUNE",
  "Your_Turn:-",
  "Rematch_On_Draw:NO",
  "To_Move:+",
  "Max_Moves:256",
  "BEGIN Time",
  "Time_Unit:1sec",
  "Total_Time:600",
  "Byoyomi:10",
  "Least_Time_Per_Move:1",
  "END Time",
  "BEGIN Position",
  "局面1行目",
  "局面2行目",
  "END Position",
  "END Game_Summary",
];

const mockGameSummaryWithIncrement = [
  "BEGIN Game_Summary",
  "Protocol_Version:1.2",
  "Protocol_Mode:Server",
  "Format:Shogi 1.0",
  "Declaration:Jishogi 1.1",
  "Game_ID:20150505-CSA25-3-5-7",
  "Name+:TANUKI",
  "Name-:KITSUNE",
  "Your_Turn:+",
  "Rematch_On_Draw:NO",
  "To_Move:+",
  "Max_Moves:256",
  "BEGIN Time",
  "Time_Unit:1sec",
  "Total_Time:900",
  "Increment:5",
  "Least_Time_Per_Move:0",
  "END Time",
  "BEGIN Position",
  "局面1行目",
  "局面2行目",
  "END Position",
  "END Game_Summary",
];

const mockGameSummaryWithMoves = [
  "BEGIN Game_Summary",
  "Protocol_Version:1.2",
  "Protocol_Mode:Server",
  "Format:Shogi 1.0",
  "Declaration:Jishogi 1.1",
  "Game_ID:20150505-CSA25-3-5-7",
  "Name+:TANUKI",
  "Name-:KITSUNE",
  "Your_Turn:+",
  "Rematch_On_Draw:NO",
  "To_Move:+",
  "Max_Moves:256",
  "BEGIN Time",
  "Time_Unit:1sec",
  "Total_Time:900",
  "Increment:5",
  "Least_Time_Per_Move:0",
  "END Time",
  "BEGIN Position",
  "P1-HI-KA-GI-KI-OU",
  "P2 *  *  *  * -FU",
  "P3 *  *  *  *  * ",
  "P4+FU *  *  *  * ",
  "P5+OU+KI+GI+KA+HI",
  "P+",
  "P-",
  "+",
  "+5453FU,T12",
  "-1213FU,T6",
  "+4544KI,T5",
  "-2122KI,T7",
  "END Position",
  "END Game_Summary",
];

const mockGameSummary1msec = [
  "BEGIN Game_Summary",
  "Protocol_Version:1.2",
  "Protocol_Mode:Server",
  "Format:Shogi 1.0",
  "Declaration:Jishogi 1.1",
  "Game_ID:20150505-CSA25-3-5-7",
  "Name+:TANUKI",
  "Name-:KITSUNE",
  "Your_Turn:+",
  "Rematch_On_Draw:NO",
  "To_Move:+",
  "Max_Moves:256",
  "BEGIN Time",
  "Time_Unit:1msec",
  "Total_Time:900000",
  "Increment:5000",
  "Least_Time_Per_Move:0",
  "END Time",
  "BEGIN Position",
  "P1-HI-KA-GI-KI-OU",
  "P2 *  *  *  * -FU",
  "P3 *  *  *  *  * ",
  "P4+FU *  *  *  * ",
  "P5+OU+KI+GI+KA+HI",
  "P+",
  "P-",
  "+",
  "+5453FU,T12",
  "-1213FU,T6",
  "+4544KI,T5",
  "-2122KI,T7",
  "END Position",
  "END Game_Summary",
];

const mockGameSummary1min = [
  "BEGIN Game_Summary",
  "Protocol_Version:1.2",
  "Protocol_Mode:Server",
  "Format:Shogi 1.0",
  "Declaration:Jishogi 1.1",
  "Game_ID:20150505-CSA25-3-5-7",
  "Name+:TANUKI",
  "Name-:KITSUNE",
  "Your_Turn:+",
  "Rematch_On_Draw:NO",
  "To_Move:+",
  "Max_Moves:256",
  "BEGIN Time",
  "Time_Unit:1min",
  "Total_Time:15",
  "Byoyomi:1",
  "Least_Time_Per_Move:0",
  "END Time",
  "BEGIN Position",
  "局面1行目",
  "局面2行目",
  "END Position",
  "END Game_Summary",
];

const mockGameSummaryInvalidPosition = [
  "BEGIN Game_Summary",
  "Protocol_Version:1.2",
  "Protocol_Mode:Server",
  "Format:Shogi 1.0",
  "Declaration:Jishogi 1.1",
  "Game_ID:20150505-CSA25-3-5-7",
  "Name+:TANUKI",
  "Name-:KITSUNE",
  "Your_Turn:-",
  "Rematch_On_Draw:NO",
  "To_Move:+",
  "Max_Moves:256",
  "BEGIN Time",
  "Time_Unit:1sec",
  "Total_Time:600",
  "Byoyomi:10",
  "Least_Time_Per_Move:1",
  "END Time",
  "BEGIN Position",
  "+1514HI,T12",
  "END Position",
  "END Game_Summary",
];

const mockGameSummaryWithUnequalTime = [
  "BEGIN Game_Summary",
  "Protocol_Version:1.2",
  "Protocol_Mode:Server",
  "Format:Shogi 1.0",
  "Declaration:Jishogi 1.1",
  "Game_ID:20150505-CSA25-3-5-7",
  "Name+:TANUKI",
  "Name-:KITSUNE",
  "Your_Turn:-",
  "Rematch_On_Draw:NO",
  "To_Move:+",
  "Max_Moves:256",
  "BEGIN Time+",
  "Time_Unit:1sec",
  "Total_Time:300",
  "Byoyomi:10",
  "Least_Time_Per_Move:1",
  "END Time+",
  "BEGIN Time-",
  "Time_Unit:1sec",
  "Total_Time:600",
  "Byoyomi:30",
  "Least_Time_Per_Move:1",
  "END Time-",
  "BEGIN Position",
  "局面1行目",
  "局面2行目",
  "END Position",
  "END Game_Summary",
];

const mockGameSummaryWithUnequalTimeAndIncremnt = [
  "BEGIN Game_Summary",
  "Protocol_Version:1.2",
  "Protocol_Mode:Server",
  "Format:Shogi 1.0",
  "Declaration:Jishogi 1.1",
  "Game_ID:20150505-CSA25-3-5-7",
  "Name+:TANUKI",
  "Name-:KITSUNE",
  "Your_Turn:-",
  "Rematch_On_Draw:NO",
  "To_Move:+",
  "Max_Moves:256",
  "BEGIN Time+",
  "Time_Unit:1sec",
  "Total_Time:300",
  "Increment:5",
  "Delay:1",
  "Least_Time_Per_Move:1",
  "END Time+",
  "BEGIN Time-",
  "Time_Unit:1sec",
  "Total_Time:600",
  "Increment:10",
  "Least_Time_Per_Move:1",
  "END Time-",
  "BEGIN Position",
  "局面1行目",
  "局面2行目",
  "END Position",
  "END Game_Summary",
];

function bindHandlers(client: Client) {
  const handlers = {
    mockOnGameSummary: vi.fn(),
    mockOnReject: vi.fn(),
    mockOnStart: vi.fn(),
    mockOnMove: vi.fn(),
    mockOnGameResult: vi.fn(),
    mockOnClose: vi.fn(),
    mockOnError: vi.fn(),
  };
  client.on("gameSummary", handlers.mockOnGameSummary);
  client.on("reject", handlers.mockOnReject);
  client.on("start", handlers.mockOnStart);
  client.on("move", handlers.mockOnMove);
  client.on("gameResult", handlers.mockOnGameResult);
  client.on("close", handlers.mockOnClose);
  client.on("error", handlers.mockOnError);
  return handlers;
}

describe("background/csa/client", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("singleGame/winByResign", async () => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    expect(mockSocket).toBeCalledTimes(0);
    client.login();
    expect(mockSocket).toBeCalledTimes(1);
    expect(mockSocket.mock.calls[0][0]).toBe("test-server");
    expect(mockSocket.mock.calls[0][1]).toBe(4081);
    const socketHandlers = mockSocket.mock.calls[0][2];
    expect(mockSocket.prototype.write).toBeCalledTimes(0);
    socketHandlers.onConnect();
    expect(mockSocket.prototype.write).toBeCalledTimes(1);
    expect(mockSocket.prototype.write.mock.calls[0][0]).toBe("LOGIN TestPlayer test-password");
    expect(mockSocket.prototype.write).toBeCalledTimes(1);
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    for (const line of mockGameSummary) {
      socketHandlers.onRead(line);
    }
    expect(clientHandlers.mockOnGameSummary).toBeCalledTimes(1);
    expect(clientHandlers.mockOnGameSummary.mock.calls[0][0]).toStrictEqual({
      id: "20150505-CSA25-3-5-7",
      players: {
        black: {
          playerName: "TANUKI",
          time: { timeUnitMs: 1000, totalTime: 600, byoyomi: 10, delay: 0, increment: 0 },
        },
        white: {
          playerName: "KITSUNE",
          time: { timeUnitMs: 1000, totalTime: 600, byoyomi: 10, delay: 0, increment: 0 },
        },
      },
      myColor: Color.WHITE,
      toMove: Color.BLACK,
      position: "局面1行目\n局面2行目\n",
    });
    client.agree("20150505-CSA25-3-5-7");
    expect(mockSocket.prototype.write).toBeCalledTimes(2);
    expect(mockSocket.prototype.write.mock.calls[1][0]).toBe("AGREE 20150505-CSA25-3-5-7");
    expect(clientHandlers.mockOnStart).toBeCalledTimes(0);
    socketHandlers.onRead("START:20150505-CSA25-3-5-7");
    expect(clientHandlers.mockOnStart).toBeCalledTimes(1);
    expect(clientHandlers.mockOnStart.mock.calls[0][0]).toStrictEqual({
      black: { time: 600 },
      white: { time: 600 },
    });
    expect(clientHandlers.mockOnMove).toBeCalledTimes(0);
    socketHandlers.onRead("+3534GI,T11");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(1);
    expect(clientHandlers.mockOnMove.mock.calls[0][0]).toBe("+3534GI,T11");
    expect(clientHandlers.mockOnMove.mock.calls[0][1]).toStrictEqual({
      black: { time: 589 },
      white: { time: 600 },
    });
    expect(mockSocket.prototype.write).toBeCalledTimes(2);
    client.doMove("-3132GI");
    expect(mockSocket.prototype.write).toBeCalledTimes(3);
    expect(mockSocket.prototype.write.mock.calls[2][0]).toBe("-3132GI");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(1);
    socketHandlers.onRead("-3132GI,T8");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(2);
    expect(clientHandlers.mockOnMove.mock.calls[1][0]).toBe("-3132GI,T8");
    expect(clientHandlers.mockOnMove.mock.calls[1][1]).toStrictEqual({
      black: { time: 589 },
      white: { time: 592 },
    });
    expect(clientHandlers.mockOnGameResult).toBeCalledTimes(0);
    socketHandlers.onRead("%TORYO,T20");
    socketHandlers.onRead("#RESIGN");
    socketHandlers.onRead("#WIN");
    expect(clientHandlers.mockOnGameResult).toBeCalledTimes(1);
    expect(clientHandlers.mockOnGameResult.mock.calls[0][0]).toBe(CSASpecialMove.RESIGN);
    expect(clientHandlers.mockOnGameResult.mock.calls[0][1]).toBe(CSAGameResult.WIN);
    expect(mockSocket.prototype.write).toBeCalledTimes(3);
    client.logout();
    expect(mockSocket.prototype.write).toBeCalledTimes(4);
    expect(mockSocket.prototype.write.mock.calls[3][0]).toBe("LOGOUT");
    socketHandlers.onRead("LOGOUT:completed");
    expect(clientHandlers.mockOnClose).toBeCalledTimes(0);
    socketHandlers.onClose(false);
    expect(clientHandlers.mockOnClose).toBeCalledTimes(1);
    expect(clientHandlers.mockOnReject).toBeCalledTimes(0);
  });

  it("singleGame/loseByResign", async () => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    client.login();
    const socketHandlers = mockSocket.mock.calls[0][2];
    socketHandlers.onConnect();
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    for (const line of mockGameSummary) {
      socketHandlers.onRead(line);
    }
    client.agree("20150505-CSA25-3-5-7");
    socketHandlers.onRead("START:20150505-CSA25-3-5-7");
    socketHandlers.onRead("+3534GI,T11");
    expect(mockSocket.prototype.write).toBeCalledTimes(2);
    client.resign();
    expect(mockSocket.prototype.write).toBeCalledTimes(3);
    expect(mockSocket.prototype.write.mock.calls[2][0]).toBe("%TORYO");
    expect(clientHandlers.mockOnGameResult).toBeCalledTimes(0);
    socketHandlers.onRead("%TORYO,T20");
    socketHandlers.onRead("#RESIGN");
    socketHandlers.onRead("#LOSE");
    expect(clientHandlers.mockOnGameResult).toBeCalledTimes(1);
    expect(clientHandlers.mockOnGameResult.mock.calls[0][0]).toBe(CSASpecialMove.RESIGN);
    expect(clientHandlers.mockOnGameResult.mock.calls[0][1]).toBe(CSAGameResult.LOSE);
    expect(mockSocket.prototype.write).toBeCalledTimes(3);
    client.logout();
    expect(mockSocket.prototype.write).toBeCalledTimes(4);
    expect(mockSocket.prototype.write.mock.calls[3][0]).toBe("LOGOUT");
    socketHandlers.onRead("LOGOUT:completed");
    expect(clientHandlers.mockOnClose).toBeCalledTimes(0);
    socketHandlers.onClose(false);
    expect(clientHandlers.mockOnClose).toBeCalledTimes(1);
    expect(clientHandlers.mockOnReject).toBeCalledTimes(0);
  });

  it("singleGame/floodgateComment", async () => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    expect(mockSocket).toBeCalledTimes(0);
    client.login();
    expect(mockSocket).toBeCalledTimes(1);
    expect(mockSocket.mock.calls[0][0]).toBe("test-server");
    expect(mockSocket.mock.calls[0][1]).toBe(4081);
    const socketHandlers = mockSocket.mock.calls[0][2];
    expect(mockSocket.prototype.write).toBeCalledTimes(0);
    socketHandlers.onConnect();
    expect(mockSocket.prototype.write).toBeCalledTimes(1);
    expect(mockSocket.prototype.write.mock.calls[0][0]).toBe("LOGIN TestPlayer test-password");
    expect(mockSocket.prototype.write).toBeCalledTimes(1);
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    for (const line of mockGameSummary) {
      socketHandlers.onRead(line);
    }
    expect(clientHandlers.mockOnGameSummary).toBeCalledTimes(1);
    expect(clientHandlers.mockOnGameSummary.mock.calls[0][0]).toStrictEqual({
      id: "20150505-CSA25-3-5-7",
      players: {
        black: {
          playerName: "TANUKI",
          time: { timeUnitMs: 1000, totalTime: 600, byoyomi: 10, delay: 0, increment: 0 },
        },
        white: {
          playerName: "KITSUNE",
          time: { timeUnitMs: 1000, totalTime: 600, byoyomi: 10, delay: 0, increment: 0 },
        },
      },
      myColor: Color.WHITE,
      toMove: Color.BLACK,
      position: "局面1行目\n局面2行目\n",
    });
    client.agree("20150505-CSA25-3-5-7");
    expect(mockSocket.prototype.write).toBeCalledTimes(2);
    expect(mockSocket.prototype.write.mock.calls[1][0]).toBe("AGREE 20150505-CSA25-3-5-7");
    expect(clientHandlers.mockOnStart).toBeCalledTimes(0);
    socketHandlers.onRead("START:20150505-CSA25-3-5-7");
    expect(clientHandlers.mockOnStart).toBeCalledTimes(1);
    expect(clientHandlers.mockOnStart.mock.calls[0][0]).toStrictEqual({
      black: { time: 600 },
      white: { time: 600 },
    });
    expect(clientHandlers.mockOnMove).toBeCalledTimes(0);
    socketHandlers.onRead("+3534GI,T11");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(1);
    expect(clientHandlers.mockOnMove.mock.calls[0][0]).toBe("+3534GI,T11");
    expect(clientHandlers.mockOnMove.mock.calls[0][1]).toStrictEqual({
      black: { time: 589 },
      white: { time: 600 },
    });
    expect(mockSocket.prototype.write).toBeCalledTimes(2);
    client.doMove("-3132GI", 45);
    expect(mockSocket.prototype.write).toBeCalledTimes(3);
    expect(mockSocket.prototype.write.mock.calls[2][0]).toBe("-3132GI,'* 45");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(1);
    socketHandlers.onRead("-3132GI,T8");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(2);
    expect(clientHandlers.mockOnMove.mock.calls[1][0]).toBe("-3132GI,T8");
    expect(clientHandlers.mockOnMove.mock.calls[1][1]).toStrictEqual({
      black: { time: 589 },
      white: { time: 592 },
    });
    socketHandlers.onRead("+1514HI,T6");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(3);
    expect(clientHandlers.mockOnMove.mock.calls[2][0]).toBe("+1514HI,T6");
    expect(clientHandlers.mockOnMove.mock.calls[2][1]).toStrictEqual({
      black: { time: 583 },
      white: { time: 592 },
    });
    expect(mockSocket.prototype.write).toBeCalledTimes(3);
    client.doMove("-1213FU", 60, "+1413HI -2112KI +4544KI -5152HI");
    expect(mockSocket.prototype.write).toBeCalledTimes(4);
    expect(mockSocket.prototype.write.mock.calls[3][0]).toBe(
      "-1213FU,'* 60 +1413HI -2112KI +4544KI -5152HI",
    );
    expect(clientHandlers.mockOnMove).toBeCalledTimes(3);
    socketHandlers.onRead("-1213FU,T5");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(4);
    expect(clientHandlers.mockOnMove.mock.calls[3][0]).toBe("-1213FU,T5");
    expect(clientHandlers.mockOnMove.mock.calls[3][1]).toStrictEqual({
      black: { time: 583 },
      white: { time: 587 },
    });
    expect(clientHandlers.mockOnGameResult).toBeCalledTimes(0);
    socketHandlers.onRead("%TORYO,T20");
    socketHandlers.onRead("#RESIGN");
    socketHandlers.onRead("#WIN");
    expect(clientHandlers.mockOnGameResult).toBeCalledTimes(1);
    expect(clientHandlers.mockOnGameResult.mock.calls[0][0]).toBe(CSASpecialMove.RESIGN);
    expect(clientHandlers.mockOnGameResult.mock.calls[0][1]).toBe(CSAGameResult.WIN);
    expect(mockSocket.prototype.write).toBeCalledTimes(4);
    client.logout();
    expect(mockSocket.prototype.write).toBeCalledTimes(5);
    expect(mockSocket.prototype.write.mock.calls[4][0]).toBe("LOGOUT");
    socketHandlers.onRead("LOGOUT:completed");
    expect(clientHandlers.mockOnClose).toBeCalledTimes(0);
    socketHandlers.onClose(false);
    expect(clientHandlers.mockOnClose).toBeCalledTimes(1);
    expect(clientHandlers.mockOnReject).toBeCalledTimes(0);
  });

  it("reject", async () => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    client.login();
    const socketHandlers = mockSocket.mock.calls[0][2];
    socketHandlers.onConnect();
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    for (const line of mockGameSummary) {
      socketHandlers.onRead(line);
    }
    client.reject("20150505-CSA25-3-5-7");
    expect(mockSocket.prototype.write).toBeCalledTimes(2);
    expect(mockSocket.prototype.write.mock.calls[1][0]).toBe("REJECT 20150505-CSA25-3-5-7");
    expect(clientHandlers.mockOnReject).toBeCalledTimes(0);
    socketHandlers.onRead("REJECT:20150505-CSA25-3-5-7 by Player1");
    expect(clientHandlers.mockOnReject).toBeCalledTimes(1);
    expect(mockSocket.prototype.write).toBeCalledTimes(2);
    client.logout();
    expect(mockSocket.prototype.write).toBeCalledTimes(3);
    expect(mockSocket.prototype.write.mock.calls[2][0]).toBe("LOGOUT");
    socketHandlers.onRead("LOGOUT:completed");
    expect(clientHandlers.mockOnClose).toBeCalledTimes(0);
    socketHandlers.onClose(false);
    expect(clientHandlers.mockOnClose).toBeCalledTimes(1);
  });

  it("rejectByAnotherPlayer", async () => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    client.login();
    const socketHandlers = mockSocket.mock.calls[0][2];
    socketHandlers.onConnect();
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    for (const line of mockGameSummary) {
      socketHandlers.onRead(line);
    }
    client.agree("20150505-CSA25-3-5-7");
    expect(clientHandlers.mockOnReject).toBeCalledTimes(0);
    socketHandlers.onRead("REJECT:20150505-CSA25-3-5-7 by Player2");
    expect(clientHandlers.mockOnReject).toBeCalledTimes(1);
    expect(mockSocket.prototype.write).toBeCalledTimes(2);
    client.logout();
    expect(mockSocket.prototype.write).toBeCalledTimes(3);
    expect(mockSocket.prototype.write.mock.calls[2][0]).toBe("LOGOUT");
    socketHandlers.onRead("LOGOUT:completed");
    expect(clientHandlers.mockOnClose).toBeCalledTimes(0);
    socketHandlers.onClose(false);
    expect(clientHandlers.mockOnClose).toBeCalledTimes(1);
  });

  it("stop", async () => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    client.login();
    const socketHandlers = mockSocket.mock.calls[0][2];
    socketHandlers.onConnect();
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    for (const line of mockGameSummary) {
      socketHandlers.onRead(line);
    }
    client.agree("20150505-CSA25-3-5-7");
    socketHandlers.onRead("START:20150505-CSA25-3-5-7");
    socketHandlers.onRead("+3534GI,T11");
    expect(mockSocket.prototype.write).toBeCalledTimes(2);
    client.stop();
    expect(mockSocket.prototype.write).toBeCalledTimes(3);
    expect(mockSocket.prototype.write.mock.calls[2][0]).toBe("%CHUDAN");
    expect(clientHandlers.mockOnGameResult).toBeCalledTimes(0);
    socketHandlers.onRead("#CHUDAN");
    expect(clientHandlers.mockOnGameResult).toBeCalledTimes(1);
    expect(clientHandlers.mockOnGameResult.mock.calls[0][0]).toBe(CSASpecialMove.UNKNOWN);
    expect(clientHandlers.mockOnGameResult.mock.calls[0][1]).toBe(CSAGameResult.CHUDAN);
    expect(mockSocket.prototype.write).toBeCalledTimes(3);
    client.logout();
    expect(mockSocket.prototype.write).toBeCalledTimes(4);
    expect(mockSocket.prototype.write.mock.calls[3][0]).toBe("LOGOUT");
    socketHandlers.onRead("LOGOUT:completed");
    expect(clientHandlers.mockOnClose).toBeCalledTimes(0);
    socketHandlers.onClose(false);
    expect(clientHandlers.mockOnClose).toBeCalledTimes(1);
    expect(clientHandlers.mockOnReject).toBeCalledTimes(0);
  });

  it("loginIncorrect", async () => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    client.login();
    const socketHandlers = mockSocket.mock.calls[0][2];
    socketHandlers.onConnect();
    expect(clientHandlers.mockOnError).toBeCalledTimes(0);
    expect(mockSocket.prototype.end).toBeCalledTimes(0);
    socketHandlers.onRead("LOGIN:incorrect");
    expect(clientHandlers.mockOnError).toBeCalledTimes(1);
    expect(clientHandlers.mockOnError.mock.calls[0][0].toString()).toBe(
      "Error: CSAサーバーへのログインが拒否されました。",
    );
    expect(mockSocket.prototype.end).toBeCalledTimes(1);
    socketHandlers.onClose(false);
    expect(clientHandlers.mockOnError).toBeCalledTimes(2);
    expect(clientHandlers.mockOnError.mock.calls[1][0].toString()).toBe(
      "Error: CSAサーバーへの接続が切れました。",
    );
  });

  it("failedToConnect", async () => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    client.login();
    const socketHandlers = mockSocket.mock.calls[0][2];
    expect(clientHandlers.mockOnError).toBeCalledTimes(0);
    expect(clientHandlers.mockOnClose).toBeCalledTimes(0);
    socketHandlers.onClose(true);
    expect(clientHandlers.mockOnError).toBeCalledTimes(1);
    expect(clientHandlers.mockOnError.mock.calls[0][0].toString()).toBe(
      "Error: CSAサーバーに接続できませんでした。",
    );
    expect(clientHandlers.mockOnClose).toBeCalledTimes(1);
  });

  it("increment", async () => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    client.login();
    const socketHandlers = mockSocket.mock.calls[0][2];
    socketHandlers.onConnect();
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    for (const line of mockGameSummaryWithIncrement) {
      socketHandlers.onRead(line);
    }
    expect(clientHandlers.mockOnGameSummary).toBeCalledTimes(1);
    expect(clientHandlers.mockOnGameSummary.mock.calls[0][0]).toStrictEqual({
      id: "20150505-CSA25-3-5-7",
      players: {
        black: {
          playerName: "TANUKI",
          time: { timeUnitMs: 1000, totalTime: 900, byoyomi: 0, delay: 0, increment: 5 },
        },
        white: {
          playerName: "KITSUNE",
          time: { timeUnitMs: 1000, totalTime: 900, byoyomi: 0, delay: 0, increment: 5 },
        },
      },
      myColor: Color.BLACK,
      toMove: Color.BLACK,
      position: "局面1行目\n局面2行目\n",
    });
    client.agree("20150505-CSA25-3-5-7");
    socketHandlers.onRead("START:20150505-CSA25-3-5-7");
    expect(clientHandlers.mockOnStart).toBeCalledTimes(1);
    expect(clientHandlers.mockOnStart.mock.calls[0][0]).toStrictEqual({
      black: { time: 905 }, // 900 + 5
      white: { time: 905 }, // 900 + 5
    });
    client.doMove("+3534GI");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(0);
    socketHandlers.onRead("+3534GI,T11");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(1);
    expect(clientHandlers.mockOnMove.mock.calls[0][0]).toBe("+3534GI,T11");
    expect(clientHandlers.mockOnMove.mock.calls[0][1]).toStrictEqual({
      black: { time: 899 }, // 905 - 11 + 5
      white: { time: 905 },
    });
    expect(clientHandlers.mockOnMove).toBeCalledTimes(1);
    socketHandlers.onRead("-3132GI,T8");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(2);
    expect(clientHandlers.mockOnMove.mock.calls[1][0]).toBe("-3132GI,T8");
    expect(clientHandlers.mockOnMove.mock.calls[1][1]).toStrictEqual({
      black: { time: 899 },
      white: { time: 902 }, // 905 - 8 + 5
    });
  });

  it("beginPositionWithMoves", async () => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    client.login();
    const socketHandlers = mockSocket.mock.calls[0][2];
    socketHandlers.onConnect();
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    for (const line of mockGameSummaryWithMoves) {
      socketHandlers.onRead(line);
    }
    expect(clientHandlers.mockOnGameSummary).toBeCalledTimes(1);
    expect(clientHandlers.mockOnGameSummary.mock.calls[0][0]).toStrictEqual({
      id: "20150505-CSA25-3-5-7",
      players: {
        black: {
          playerName: "TANUKI",
          time: { timeUnitMs: 1000, totalTime: 900, byoyomi: 0, delay: 0, increment: 5 },
        },
        white: {
          playerName: "KITSUNE",
          time: { timeUnitMs: 1000, totalTime: 900, byoyomi: 0, delay: 0, increment: 5 },
        },
      },
      myColor: Color.BLACK,
      toMove: Color.BLACK,
      position:
        "P1-HI-KA-GI-KI-OU\n" +
        "P2 *  *  *  * -FU\n" +
        "P3 *  *  *  *  * \n" +
        "P4+FU *  *  *  * \n" +
        "P5+OU+KI+GI+KA+HI\n" +
        "P+\n" +
        "P-\n" +
        "+\n" +
        "+5453FU,T12\n" +
        "-1213FU,T6\n" +
        "+4544KI,T5\n" +
        "-2122KI,T7\n",
    });
    client.agree("20150505-CSA25-3-5-7");
    socketHandlers.onRead("START:20150505-CSA25-3-5-7");
    expect(clientHandlers.mockOnStart).toBeCalledTimes(1);
    expect(clientHandlers.mockOnStart.mock.calls[0][0]).toStrictEqual({
      black: { time: 898 }, // 900 + (5 - 12) + (5 - 5) + 5
      white: { time: 902 }, // 900 + (5 - 6) + (5 - 7) + 5
    });
    client.doMove("+3534GI");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(0);
    socketHandlers.onRead("+3534GI,T11");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(1);
    expect(clientHandlers.mockOnMove.mock.calls[0][0]).toBe("+3534GI,T11");
    expect(clientHandlers.mockOnMove.mock.calls[0][1]).toStrictEqual({
      black: { time: 892 }, // 898 - 11 + 5
      white: { time: 902 },
    });
    expect(clientHandlers.mockOnMove).toBeCalledTimes(1);
    socketHandlers.onRead("-3132GI,T8");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(2);
    expect(clientHandlers.mockOnMove.mock.calls[1][0]).toBe("-3132GI,T8");
    expect(clientHandlers.mockOnMove.mock.calls[1][1]).toStrictEqual({
      black: { time: 892 },
      white: { time: 899 }, // 902 - 8 + 5
    });
  });

  it("timeUnit1msec", async () => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    client.login();
    const socketHandlers = mockSocket.mock.calls[0][2];
    socketHandlers.onConnect();
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    for (const line of mockGameSummary1msec) {
      socketHandlers.onRead(line);
    }
    expect(clientHandlers.mockOnGameSummary).toBeCalledTimes(1);
    expect(clientHandlers.mockOnGameSummary.mock.calls[0][0]).toStrictEqual({
      id: "20150505-CSA25-3-5-7",
      players: {
        black: {
          playerName: "TANUKI",
          time: {
            timeUnitMs: 1,
            totalTime: 900 * 1e3,
            byoyomi: 0,
            delay: 0,
            increment: 5 * 1e3,
          },
        },
        white: {
          playerName: "KITSUNE",
          time: {
            timeUnitMs: 1,
            totalTime: 900 * 1e3,
            byoyomi: 0,
            delay: 0,
            increment: 5 * 1e3,
          },
        },
      },
      myColor: Color.BLACK,
      toMove: Color.BLACK,
      position:
        "P1-HI-KA-GI-KI-OU\n" +
        "P2 *  *  *  * -FU\n" +
        "P3 *  *  *  *  * \n" +
        "P4+FU *  *  *  * \n" +
        "P5+OU+KI+GI+KA+HI\n" +
        "P+\n" +
        "P-\n" +
        "+\n" +
        "+5453FU,T12\n" +
        "-1213FU,T6\n" +
        "+4544KI,T5\n" +
        "-2122KI,T7\n",
    });
    client.agree("20150505-CSA25-3-5-7");
    socketHandlers.onRead("START:20150505-CSA25-3-5-7");
    expect(clientHandlers.mockOnStart).toBeCalledTimes(1);
    expect(clientHandlers.mockOnStart.mock.calls[0][0]).toStrictEqual({
      black: { time: 898 * 1e3 }, // 900 + (5 - 12) + (5 - 5) + 5
      white: { time: 902 * 1e3 }, // 900 + (5 - 6) + (5 - 7) + 5
    });
    client.doMove("+3534GI");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(0);
    socketHandlers.onRead("+3534GI,T11");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(1);
    expect(clientHandlers.mockOnMove.mock.calls[0][0]).toBe("+3534GI,T11");
    expect(clientHandlers.mockOnMove.mock.calls[0][1]).toStrictEqual({
      black: { time: 892 * 1e3 }, // 898 - 11 + 5
      white: { time: 902 * 1e3 },
    });
    expect(clientHandlers.mockOnMove).toBeCalledTimes(1);
    socketHandlers.onRead("-3132GI,T8");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(2);
    expect(clientHandlers.mockOnMove.mock.calls[1][0]).toBe("-3132GI,T8");
    expect(clientHandlers.mockOnMove.mock.calls[1][1]).toStrictEqual({
      black: { time: 892 * 1e3 },
      white: { time: 899 * 1e3 }, // 902 - 8 + 5
    });
  });

  it("timeUnit1min", async () => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    client.login();
    const socketHandlers = mockSocket.mock.calls[0][2];
    socketHandlers.onConnect();
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    for (const line of mockGameSummary1min) {
      socketHandlers.onRead(line);
    }
    expect(clientHandlers.mockOnGameSummary).toBeCalledTimes(1);
    expect(clientHandlers.mockOnGameSummary.mock.calls[0][0]).toStrictEqual({
      id: "20150505-CSA25-3-5-7",
      players: {
        black: {
          playerName: "TANUKI",
          time: { timeUnitMs: 60 * 1e3, totalTime: 15, byoyomi: 1, delay: 0, increment: 0 },
        },
        white: {
          playerName: "KITSUNE",
          time: { timeUnitMs: 60 * 1e3, totalTime: 15, byoyomi: 1, delay: 0, increment: 0 },
        },
      },
      myColor: Color.BLACK,
      toMove: Color.BLACK,
      position: "局面1行目\n局面2行目\n",
    });
    client.agree("20150505-CSA25-3-5-7");
    socketHandlers.onRead("START:20150505-CSA25-3-5-7");
    expect(clientHandlers.mockOnStart).toBeCalledTimes(1);
    expect(clientHandlers.mockOnStart.mock.calls[0][0]).toStrictEqual({
      black: { time: 15 },
      white: { time: 15 },
    });
    client.doMove("+3534GI");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(0);
    socketHandlers.onRead("+3534GI,T60");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(1);
    expect(clientHandlers.mockOnMove.mock.calls[0][0]).toBe("+3534GI,T60");
    expect(clientHandlers.mockOnMove.mock.calls[0][1]).toStrictEqual({
      black: { time: 14 },
      white: { time: 15 },
    });
    expect(clientHandlers.mockOnMove).toBeCalledTimes(1);
    socketHandlers.onRead("-3132GI,T120");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(2);
    expect(clientHandlers.mockOnMove.mock.calls[1][0]).toBe("-3132GI,T120");
    expect(clientHandlers.mockOnMove.mock.calls[1][1]).toStrictEqual({
      black: { time: 14 },
      white: { time: 13 },
    });
  });

  it("decimalConsumedTime", async () => {
    // CSA V3 ではミリ秒を表現するために消費時間に小数を使用できる。
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    client.login();
    const socketHandlers = mockSocket.mock.calls[0][2];
    socketHandlers.onConnect();
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    for (const line of mockGameSummary) {
      socketHandlers.onRead(line);
    }
    client.agree("20150505-CSA25-3-5-7");
    socketHandlers.onRead("START:20150505-CSA25-3-5-7");
    expect(clientHandlers.mockOnStart.mock.calls[0][0]).toStrictEqual({
      black: { time: 600 },
      white: { time: 600 },
    });
    socketHandlers.onRead("+3534GI,T11.5");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(1);
    expect(clientHandlers.mockOnMove.mock.calls[0][1]).toStrictEqual({
      black: { time: 588.5 }, // 600 - 11.5
      white: { time: 600 },
    });
    socketHandlers.onRead("-3132GI,T8.25");
    expect(clientHandlers.mockOnMove).toBeCalledTimes(2);
    expect(clientHandlers.mockOnMove.mock.calls[1][1]).toStrictEqual({
      black: { time: 588.5 },
      white: { time: 591.75 }, // 600 - 8.25
    });
  });

  it("errorOfStartPosition", async () => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    expect(mockSocket).toBeCalledTimes(0);
    client.login();
    expect(mockSocket).toBeCalledTimes(1);
    expect(mockSocket.mock.calls[0][0]).toBe("test-server");
    expect(mockSocket.mock.calls[0][1]).toBe(4081);
    const socketHandlers = mockSocket.mock.calls[0][2];
    expect(mockSocket.prototype.write).toBeCalledTimes(0);
    socketHandlers.onConnect();
    expect(mockSocket.prototype.write).toBeCalledTimes(1);
    expect(mockSocket.prototype.write.mock.calls[0][0]).toBe("LOGIN TestPlayer test-password");
    expect(mockSocket.prototype.write).toBeCalledTimes(1);
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    for (const line of mockGameSummaryInvalidPosition) {
      socketHandlers.onRead(line);
    }
    expect(clientHandlers.mockOnGameSummary).toBeCalledTimes(0);
    expect(clientHandlers.mockOnError).toBeCalledTimes(1);
    expect(mockSocket.prototype.write).toBeCalledTimes(2);
    expect(mockSocket.prototype.write.mock.calls[1][0]).toBe("LOGOUT");
  });

  it("unequal_time_settings", async () => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    client.login();
    const socketHandlers = mockSocket.mock.calls[0][2];
    socketHandlers.onConnect();
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    for (const line of mockGameSummaryWithUnequalTime) {
      socketHandlers.onRead(line);
    }
    expect(clientHandlers.mockOnGameSummary).toBeCalledTimes(1);
    expect(clientHandlers.mockOnGameSummary.mock.calls[0][0]).toStrictEqual({
      id: "20150505-CSA25-3-5-7",
      players: {
        black: {
          playerName: "TANUKI",
          time: { timeUnitMs: 1000, totalTime: 300, byoyomi: 10, delay: 0, increment: 0 },
        },
        white: {
          playerName: "KITSUNE",
          time: { timeUnitMs: 1000, totalTime: 600, byoyomi: 30, delay: 0, increment: 0 },
        },
      },
      myColor: Color.WHITE,
      toMove: Color.BLACK,
      position: "局面1行目\n局面2行目\n",
    });
  });

  it("unequal_time_settings_with_increment", async () => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    client.login();
    const socketHandlers = mockSocket.mock.calls[0][2];
    socketHandlers.onConnect();
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    for (const line of mockGameSummaryWithUnequalTimeAndIncremnt) {
      socketHandlers.onRead(line);
    }
    expect(clientHandlers.mockOnGameSummary).toBeCalledTimes(1);
    expect(clientHandlers.mockOnGameSummary.mock.calls[0][0]).toStrictEqual({
      id: "20150505-CSA25-3-5-7",
      players: {
        black: {
          playerName: "TANUKI",
          time: { timeUnitMs: 1000, totalTime: 300, byoyomi: 0, delay: 1, increment: 5 },
        },
        white: {
          playerName: "KITSUNE",
          time: { timeUnitMs: 1000, totalTime: 600, byoyomi: 0, delay: 0, increment: 10 },
        },
      },
      myColor: Color.WHITE,
      toMove: Color.BLACK,
      position: "局面1行目\n局面2行目\n",
    });
  });

  // 本将棋 (9x9) のサーバー (Floodgate など) に接続した場合は、5五将棋の空の盤として
  // 対局を始めずにエラーにする。
  it.each([
    { name: "withoutMoves", moves: [] as string[] },
    { name: "withMoves", moves: ["+7776FU,T3", "-3334FU,T2"] },
  ])("reject9x9GameSummary/$name", ({ moves }) => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    client.login();
    const socketHandlers = mockSocket.mock.calls[0][2];
    socketHandlers.onConnect();
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    const begin = mockGameSummary.indexOf("BEGIN Position");
    const end = mockGameSummary.indexOf("END Position");
    const summary = [
      ...mockGameSummary.slice(0, begin + 1),
      "P1-KY-KE-GI-KI-OU-KI-GI-KE-KY",
      "P2 * -HI *  *  *  *  * -KA * ",
      "P3-FU-FU-FU-FU-FU-FU-FU-FU-FU",
      "P4 *  *  *  *  *  *  *  *  * ",
      "P5 *  *  *  *  *  *  *  *  * ",
      "P6 *  *  *  *  *  *  *  *  * ",
      "P7+FU+FU+FU+FU+FU+FU+FU+FU+FU",
      "P8 * +KA *  *  *  *  * +HI * ",
      "P9+KY+KE+GI+KI+OU+KI+GI+KE+KY",
      "P+",
      "P-",
      "+",
      ...moves,
      ...mockGameSummary.slice(end),
    ];
    for (const line of summary) {
      socketHandlers.onRead(line);
    }
    expect(clientHandlers.mockOnGameSummary).toBeCalledTimes(0);
    expect(clientHandlers.mockOnError).toBeCalledTimes(1);
    expect(mockSocket.prototype.write).toBeCalledTimes(2);
    expect(mockSocket.prototype.write.mock.calls[1][0]).toBe("LOGOUT");
  });

  // 5五将棋のサーバーが "PI" で初期局面を送ってきた場合。
  it("beginPositionPI", () => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    client.login();
    const socketHandlers = mockSocket.mock.calls[0][2];
    socketHandlers.onConnect();
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    const begin = mockGameSummary.indexOf("BEGIN Position");
    const end = mockGameSummary.indexOf("END Position");
    const summary = [
      ...mockGameSummary.slice(0, begin + 1),
      "PI",
      "+",
      "+5453FU,T4",
      ...mockGameSummary.slice(end),
    ];
    for (const line of summary) {
      socketHandlers.onRead(line);
    }
    expect(clientHandlers.mockOnError).toBeCalledTimes(0);
    expect(clientHandlers.mockOnGameSummary).toBeCalledTimes(1);
    expect(clientHandlers.mockOnGameSummary.mock.calls[0][0].position).toBe("PI\n+\n+5453FU,T4\n");
    client.agree("20150505-CSA25-3-5-7");
    socketHandlers.onRead("START:20150505-CSA25-3-5-7");
    expect(clientHandlers.mockOnStart.mock.calls[0][0]).toStrictEqual({
      black: { time: 596 }, // 600 - 4
      white: { time: 600 },
    });
  });

  // 5五将棋の千日手は先手の負け。サーバーが #SENNICHITE に続けて勝敗を送った場合は、
  // 引き分けに読み替えずにそのまま伝える。
  it.each([
    { result: "#WIN", expected: CSAGameResult.WIN },
    { result: "#LOSE", expected: CSAGameResult.LOSE },
    { result: "#DRAW", expected: CSAGameResult.DRAW },
  ])("sennichite/$result", ({ result, expected }) => {
    const client = new Client(123, csaServerSettings, log4js.getLogger());
    const clientHandlers = bindHandlers(client);
    client.login();
    const socketHandlers = mockSocket.mock.calls[0][2];
    socketHandlers.onConnect();
    socketHandlers.onRead("LOGIN:TestPlayer OK");
    for (const line of mockGameSummary) {
      socketHandlers.onRead(line);
    }
    client.agree("20150505-CSA25-3-5-7");
    socketHandlers.onRead("START:20150505-CSA25-3-5-7");
    socketHandlers.onRead("+3534GI,T1");
    socketHandlers.onRead("#SENNICHITE");
    socketHandlers.onRead(result);
    expect(clientHandlers.mockOnGameResult).toBeCalledTimes(1);
    expect(clientHandlers.mockOnGameResult.mock.calls[0][0]).toBe(CSASpecialMove.SENNICHITE);
    expect(clientHandlers.mockOnGameResult.mock.calls[0][1]).toBe(expected);
  });
});
