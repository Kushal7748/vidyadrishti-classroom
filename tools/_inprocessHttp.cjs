/**
 * In-process Express request dispatcher for tests.
 * Uses genuine Node IncomingMessage / ServerResponse instances so Express
 * prototype chaining, headers, body parsing, and error handling work identically
 * to live HTTP without requiring loopback TCP socket permissions.
 */

"use strict";

const { IncomingMessage, ServerResponse } = require("http");
const { PassThrough } = require("stream");

function dispatchExpress(app, reqPath, options = {}) {
  return new Promise((resolve, reject) => {
    const method = (options.method || "GET").toUpperCase();
    const rawHeaders = { ...(options.headers || {}) };
    const headers = {};
    for (const [k, v] of Object.entries(rawHeaders)) {
      headers[k.toLowerCase()] = String(v);
    }

    let bodyBuf = null;
    if (options.body !== undefined) {
      const str = typeof options.body === "string" ? options.body : JSON.stringify(options.body);
      bodyBuf = Buffer.from(str, "utf8");
      if (!headers["content-type"]) headers["content-type"] = "application/json";
      headers["content-length"] = String(bodyBuf.length);
    }

    const socket = new PassThrough();
    socket.remoteAddress = "127.0.0.1";
    socket.writable = true;
    socket.destroy = () => {};

    const req = new IncomingMessage(socket);
    req.url = reqPath;
    req.originalUrl = reqPath;
    req.method = method;
    req.headers = headers;

    const res = new ServerResponse(req);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.assignSocket(socket);

    res.write = (chunk, encoding, cb) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof encoding === "string" ? encoding : "utf8"));
      }
      return origWrite(chunk, encoding, cb);
    };

    res.end = (chunk, encoding, cb) => {
      if (chunk && typeof chunk !== "function") {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof encoding === "string" ? encoding : "utf8"));
      }
      const resHeaders = {};
      for (const [k, v] of Object.entries(res.getHeaders())) {
        resHeaders[k.toLowerCase()] = v;
      }
      const raw = Buffer.concat(chunks).toString("utf8");
      let json = null;
      try {
        json = raw ? JSON.parse(raw) : {};
      } catch {
        // non-JSON response body
      }
      origEnd(chunk, encoding, cb);
      resolve({ status: res.statusCode, headers: resHeaders, data: json || {}, json, raw });
    };

    app(req, res, (err) => {
      if (err) return reject(err);
      if (!res.writableEnded) {
        res.statusCode = 404;
        res.end(JSON.stringify({ error: "Not found" }));
      }
    });

    if (bodyBuf) req.push(bodyBuf);
    req.push(null);
  });
}

module.exports = { dispatchExpress };
