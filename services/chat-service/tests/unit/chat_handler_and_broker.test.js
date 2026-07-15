jest.mock("mongoose", () => {
  const actual = jest.requireActual("mongoose");
  const models = {};
  const roomModel = {
    findById: jest.fn(),
    find: jest.fn(),
    findByIdAndUpdate: jest.fn(),
    create: jest.fn(),
    deleteOne: jest.fn(),
  };
  const messageModel = {
    create: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
    deleteOne: jest.fn(),
    deleteMany: jest.fn(),
  };
  models.ChatRoom = roomModel;
  models.ChatMessage = messageModel;

  return {
    ...actual,
    models,
    model: jest.fn((name) => {
      if (name === "ChatRoom") {
        models.ChatRoom = roomModel;
        return roomModel;
      }
      if (name === "ChatMessage") {
        models.ChatMessage = messageModel;
        return messageModel;
      }
      return {};
    }),
    Schema: actual.Schema,
  };
});

const express = require("express");
const request = require("supertest");
const { registerChatHandlers } = require("../../internal/handlers/chat_handler");

const mongoose = require("mongoose");

describe("chat handler unit", () => {
  function makeApp(overrides = {}) {
    const app = express();
    app.use(express.json());
    const deps = {
      chatService: {
        createRoom: jest.fn(),
        joinRoom: jest.fn(),
        leaveRoom: jest.fn(),
        addMessage: jest.fn().mockResolvedValue({
          id: "m1",
          roomId: "r1",
          userId: "u1",
          content: "hello",
        }),
        getMessages: jest.fn(),
        editMessage: jest.fn(),
        deleteMessage: jest.fn(),
        listRooms: jest.fn().mockResolvedValue([]),
      },
      metricsService: {
        incMessages: jest.fn(),
        register: { contentType: "text/plain", metrics: jest.fn().mockResolvedValue("") },
        getMetricsSummary: jest.fn().mockReturnValue({}),
      },
      brokerService: { publishMessageCreated: jest.fn().mockResolvedValue(true) },
      wsBroadcast: jest.fn(),
      ...overrides,
    };
    registerChatHandlers(app, deps);
    return { app, deps };
  }

  test("message creation publishes broker event", async () => {
    const { app, deps } = makeApp();
    // userId must come from x-user-id header (security fix #20), not request body
    const res = await request(app)
      .post("/rooms/r1/messages")
      .set("x-user-id", "u1")
      .send({ content: "hello" });
    expect(res.status).toBe(201);
    expect(deps.brokerService.publishMessageCreated).toHaveBeenCalledTimes(1);
    expect(deps.metricsService.incMessages).toHaveBeenCalledTimes(1);
  });

  test("join returns 401 when x-user-id header is missing", async () => {
    const { app } = makeApp();
    // No x-user-id header → 401 Unauthorized (security fix #20)
    const res = await request(app).post("/rooms/r1/join").send({});
    expect(res.status).toBe(401);
  });

  test("leave returns 401 when x-user-id header is missing", async () => {
    const { app } = makeApp();
    // No x-user-id header → 401 Unauthorized (security fix #20)
    const res = await request(app).post("/rooms/r1/leave").send({});
    expect(res.status).toBe(401);
  });

  test("delete room allows a member to remove the room", async () => {
    const { app } = makeApp({
      chatService: {
        createRoom: jest.fn(),
        joinRoom: jest.fn(),
        leaveRoom: jest.fn(),
        addMessage: jest.fn(),
        getMessages: jest.fn(),
        editMessage: jest.fn(),
        deleteMessage: jest.fn(),
        listRooms: jest.fn(),
        deleteRoom: jest.fn().mockResolvedValue(undefined),
      },
    });

    const res = await request(app).delete("/rooms/r1").set("x-user-id", "u1");
    expect(res.status).toBe(204);
  });
});

describe("repository deletion rules", () => {
  test("deleteRoom allows a room member even when ownerId differs", async () => {
    jest.resetModules();
    const mongoose = require("mongoose");
    const roomModel = {
      findById: jest.fn(),
      find: jest.fn(),
      findByIdAndUpdate: jest.fn(),
      create: jest.fn(),
      deleteOne: jest.fn(),
    };
    const messageModel = {
      create: jest.fn(),
      findOne: jest.fn(),
      find: jest.fn(),
      deleteOne: jest.fn(),
      deleteMany: jest.fn(),
    };
    mongoose.models.ChatRoom = roomModel;
    mongoose.models.ChatMessage = messageModel;

    const chatRepository = require("../../internal/repository/chat_repository");

    roomModel.findById.mockResolvedValue({ _id: "room-1", ownerId: "someone-else", members: ["u1"] });
    messageModel.deleteMany.mockResolvedValue({});
    roomModel.deleteOne.mockResolvedValue({});

    await expect(chatRepository.deleteRoom("room-1", "u1")).resolves.toBeUndefined();
    expect(messageModel.deleteMany).toHaveBeenCalledWith({ roomId: "room-1" });
    expect(roomModel.deleteOne).toHaveBeenCalledWith({ _id: "room-1" });
  });

  test("deleteRoom tolerates case and whitespace differences in owner identifiers", async () => {
    jest.resetModules();
    const mongoose = require("mongoose");
    const roomModel = {
      findById: jest.fn(),
      find: jest.fn(),
      findByIdAndUpdate: jest.fn(),
      create: jest.fn(),
      deleteOne: jest.fn(),
    };
    const messageModel = {
      create: jest.fn(),
      findOne: jest.fn(),
      find: jest.fn(),
      deleteOne: jest.fn(),
      deleteMany: jest.fn(),
    };
    mongoose.models.ChatRoom = roomModel;
    mongoose.models.ChatMessage = messageModel;

    const chatRepository = require("../../internal/repository/chat_repository");

    roomModel.findById.mockResolvedValue({ _id: "room-1", ownerId: "  User-123  ", members: [] });
    messageModel.deleteMany.mockResolvedValue({});
    roomModel.deleteOne.mockResolvedValue({});

    await expect(chatRepository.deleteRoom("room-1", "user-123")).resolves.toBeUndefined();
    expect(messageModel.deleteMany).toHaveBeenCalledWith({ roomId: "room-1" });
    expect(roomModel.deleteOne).toHaveBeenCalledWith({ _id: "room-1" });
  });
});

describe("broker publish function", () => {
  afterEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
  });

  test("publish returns false when channel is not connected", async () => {
    const broker = require("../../internal/services/broker_service");
    await expect(broker.publishMessageCreated({ messageId: "m1" })).resolves.toBe(false);
  });

  test("connectBroker creates durable exchange", async () => {
    const mockChannel = {
      assertExchange: jest.fn().mockResolvedValue(undefined),
      publish: jest.fn().mockReturnValue(true),
      waitForConfirms: jest.fn().mockResolvedValue(undefined),
    };
    const mockConn = { createConfirmChannel: jest.fn().mockResolvedValue(mockChannel) };
    jest.doMock("amqplib", () => ({ connect: jest.fn().mockResolvedValue(mockConn) }));

    const broker = require("../../internal/services/broker_service");
    await broker.connectBroker();
    expect(mockChannel.assertExchange).toHaveBeenCalledWith("chat.events", "topic", { durable: true });
  });
});
