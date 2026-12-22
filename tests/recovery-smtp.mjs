// No external messages. A local SMTP receiver negotiates STARTTLS with a temporary certificate.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { createServer } from "node:net";
import { createSecureContext, TLSSocket } from "node:tls";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { edition } from "../legal.mjs";
const dir = mkdtempSync(join(tmpdir(), "hr-mail-"));
const key = join(dir, "key.pem"),
  cert = join(dir, "cert.pem");
let smtp, child;
try {
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "1",
      "-keyout",
      key,
      "-out",
      cert,
      "-subj",
      "/CN=localhost",
      "-addext",
      "subjectAltName=IP:127.0.0.1,DNS:localhost",
    ],
    { stdio: "ignore" },
  );
  const secureContext = createSecureContext({
    key: readFileSync(key),
    cert: readFileSync(cert),
  });
  const receiver = Promise.withResolvers();
  function attach(socket) {
    let buffer = "",
      data = false,
      lines = [];
    socket.on("data", function read(part) {
      buffer += part.toString();
      while (buffer.includes("\r\n")) {
        const i = buffer.indexOf("\r\n"),
          line = buffer.slice(0, i);
        buffer = buffer.slice(i + 2);
        if (data) {
          if (line !== ".") {
            lines.push(line);
            continue;
          }
          data = false;
          socket.write("250 OK\r\n");
          receiver.resolve(lines.join("\n"));
          continue;
        }
        if (line.startsWith("EHLO"))
          socket.write(
            socket.encrypted
              ? "250-HRmeet\r\n250 AUTH PLAIN\r\n"
              : "250-HRmeet\r\n250 STARTTLS\r\n",
          );
        else if (line === "STARTTLS") {
          socket.removeListener("data", read);
          socket.write("220 ready\r\n");
          attach(new TLSSocket(socket, { isServer: true, secureContext }));
          return;
        } else if (line.startsWith("AUTH ")) {
          assert(socket.encrypted);
          socket.write("235 OK\r\n");
        } else if (
          line.startsWith("MAIL FROM:") ||
          line.startsWith("RCPT TO:")
        ) {
          assert(socket.encrypted);
          socket.write("250 OK\r\n");
        } else if (line === "DATA") {
          data = true;
          socket.write("354 go\r\n");
        } else socket.end("221 bye\r\n");
      }
    });
  }
  smtp = createServer((s) => {
    attach(s);
    s.write("220 HRmeet test\r\n");
  });
  smtp.listen(0, "127.0.0.1");
  await once(smtp, "listening");
  child = spawn(process.execPath, ["server/main.mjs"], {
    env: {
      DB_FILE: join(dir, "test.db"),
      HR_SANDBOX: "1",
      PORT: "0",
      NODE_EXTRA_CA_CERTS: cert,
      SITE_URL: "https://hrmeet.example",
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: String(smtp.address().port),
      SMTP_USER: "test",
      SMTP_PASS: randomUUID(),
      SMTP_FROM: "no-reply@hrmeet.example",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const [line] = await once(child.stdout, "data", {
    signal: AbortSignal.timeout(6000),
  });
  const base = "http://127.0.0.1:" + String(line).split(" ")[1] + "/api/";
  const creds = { email: "tester@example.org", employer: true };
  for (const [path, body] of [
    [
      "register",
      {
        ...creds,
        password: randomUUID(),
        offer: edition,
        consent: edition,
        name: "Анна",
        organization: "Тест",
      },
    ],
    ["forgot-password", creds],
  ]) {
    const response = await fetch(base + path, {
      method: "POST",
      headers: { "X-HRmeet": "1", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, 200);
  }
  const mail = await Promise.race([
    receiver.promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(Error("No SMTP delivery")), 8000).unref(),
    ),
  ]);
  assert(mail.includes("To: tester@example.org"));
  const body = mail.split("\n\n").slice(1).join("\n\n");
  const text = mail.includes("Content-Transfer-Encoding: base64")
    ? Buffer.from(body, "base64").toString()
    : body.replace(/=\n/g, "");
  assert(
    /https:\/\/hrmeet\.example\/reset\/#employer\/[a-f0-9]{64}/.test(text),
  );
  console.log("STARTTLS and message to local SMTP receiver OK");
} finally {
  child?.kill();
  smtp?.close();
  if (child && child.exitCode === null && child.signalCode === null)
    await once(child, "exit");
  rmSync(dir, { recursive: true, force: true });
}
