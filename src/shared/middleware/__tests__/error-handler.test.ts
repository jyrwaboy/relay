import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { AppError } from "@/src/shared/errors/http-errors";
import { errorHandler } from "../error-handler";
import { JSON_BODY_LIMIT } from "../validate";
import { notFound } from "../not-found";

describe("error middleware", () => {
  it("formats an AppError with the error envelope", async () => {
    const app = express();
    app.get("/boom", () => {
      throw new AppError("BAD_THING", "bad thing", 418);
    });
    app.use(errorHandler);

    const res = await request(app).get("/boom");
    expect(res.status).toBe(418);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe("bad thing");
    expect(res.body.error.code).toBe("BAD_THING");
  });

  it("maps malformed JSON to 400 INVALID_JSON", async () => {
    const app = express();
    app.use(express.json({ limit: JSON_BODY_LIMIT }));
    app.post("/echo", (req, res) => res.json(req.body));
    app.use(errorHandler);

    const res = await request(app)
      .post("/echo")
      .set("content-type", "application/json")
      .send("{ not json");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_JSON");
    expect(res.body.success).toBe(false);
  });

  it("returns 404 NOT_FOUND for unknown routes", async () => {
    const app = express();
    app.use(notFound);
    app.use(errorHandler);

    const res = await request(app).get("/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
    expect(res.body.success).toBe(false);
  });

  it("hides unexpected errors as 500 INTERNAL_ERROR", async () => {
    const app = express();
    app.get("/boom", () => {
      throw new Error("secret details");
    });
    app.use(errorHandler);

    const res = await request(app).get("/boom");
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL_ERROR");
    expect(res.body.success).toBe(false);
  });
});
