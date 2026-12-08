import type { IncomingMessage, ServerResponse } from "node:http";
import { handleApi } from "../server/app.js";
import { databaseFromEnv, hasDatabase } from "../server/pg.js";

export const config = { maxDuration: 30 };

function firstHeader(req: IncomingMessage, name: string): string | undefined {
  const value = req.headers[name];
  if (Array.isArray(value)) return value[0];
  return value;
}

async function toRequest(req: IncomingMessage): Promise<Request> {
  const proto = firstHeader(req, "x-forwarded-proto")?.split(",")[0].trim() || "https";
  const host = (firstHeader(req, "x-forwarded-host") ?? firstHeader(req, "host") ?? "localhost")
    .split(",")[0]
    .trim();
  const raw = req.url ?? "/";
  const path = raw.startsWith("/") ? raw : `/${raw}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined || key === "host" || key === "content-length") continue;
    if (Array.isArray(value)) for (const entry of value) headers.append(key, entry);
    else headers.set(key, value);
  }
  headers.set("host", host);
  const method = (req.method ?? "GET").toUpperCase();
  let body: ArrayBuffer | undefined;
  if (method !== "GET" && method !== "HEAD") {
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of req) {
      const buffer = typeof chunk === "string" ? Buffer.from(chunk) : (chunk as Buffer);
      total += buffer.byteLength;
      if (total > 1_000_000) break;
      chunks.push(buffer);
    }
    if (chunks.length) {
      const buffer = Buffer.concat(chunks);
      body = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
    }
  }
  return new Request(`${proto}://${host}${path}`, { method, headers, body });
}

async function writeResponse(res: ServerResponse, response: Response): Promise<void> {
  res.statusCode = response.status;
  for (const [key, value] of response.headers) {
    if (key.toLowerCase() === "set-cookie") continue;
    res.setHeader(key, value);
  }
  const cookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  if (cookies.length) res.setHeader("set-cookie", cookies);
  const payload = Buffer.from(await response.arrayBuffer());
  res.setHeader("content-length", String(payload.byteLength));
  res.end(payload);
}

export async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!hasDatabase()) {
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(
      JSON.stringify({
        error: "The table server has no database. Add DATABASE_URL to this project's environment variables.",
      }),
    );
    return;
  }
  try {
    const request = await toRequest(req);
    const response = await handleApi(request, {
      DB: databaseFromEnv(),
      APP_NAME: "CardMaxxin",
      ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
      CROSS_SITE_COOKIES: process.env.CROSS_SITE_COOKIES,
    });
    await writeResponse(res, response);
  } catch (error) {
    console.error("api handler failure", error);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
    }
    res.end(JSON.stringify({ error: "Something went wrong on the table." }));
  }
}

export default handler;
