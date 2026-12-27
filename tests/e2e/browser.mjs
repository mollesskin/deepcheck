// Starts the installed Google Chrome with a temporary profile and controls it. No packages needed.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = process.env.CHROME || {
  darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  win32: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
}[process.platform] || "google-chrome";

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export async function openChrome() {
  const profile = mkdtempSync(join(tmpdir(), "deepcheck-test-"));
  const chrome = spawn(CHROME, [
    "--headless=new", "--remote-debugging-pipe", `--user-data-dir=${profile}`, "--no-first-run", "--window-size=1280,900",
    "--auto-select-tab-capture-source-by-title=PRACTICE CALL",
    "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows"
  ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });

  let last = 0, text = "";
  const waiting = new Map();
  chrome.stdio[4].on("data", (part) => {
    const messages = (text + part).split("\0");
    text = messages.pop();
    for (const message of messages.map((m) => JSON.parse(m))) {
      const reply = waiting.get(message.id);
      if (!reply) continue;
      waiting.delete(message.id);
      message.error ? reply.fail(new Error(message.error.message)) : reply.done(message.result);
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((done, fail) => {
    waiting.set(++last, { done, fail });
    chrome.stdio[3].write(JSON.stringify({ id: last, method, params, sessionId }) + "\0");
  });

  async function open(url, before = "") {
    const { targetId } = await send("Target.createTarget", { url: "about:blank", newWindow: true });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    await send("Page.enable", {}, sessionId);
    if (before) await send("Page.addScriptToEvaluateOnNewDocument", { source: before }, sessionId);
    const run = async (code) => {
      const { result, exceptionDetails } = await send("Runtime.evaluate", { expression: code, awaitPromise: true, returnByValue: true, userGesture: true }, sessionId);
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    };
    /** Waits until the expression becomes true, returns the seconds it took. */
    const until = async (code, seconds) => {
      const start = Date.now();
      while (Date.now() - start < seconds * 1000) {
        if (await run(`Boolean(${code})`).catch(() => false)) return (Date.now() - start) / 1000;
        await sleep(200);
      }
      throw new Error(`Not true after ${seconds} s: ${code}`);
    };
    const go = async (address) => {
      await send("Page.navigate", { url: address }, sessionId);
      await sleep(300);
      await until("document.readyState === 'complete'", 15);
    };
    await go(url);
    return { run, until, go, picture: async () => Buffer.from((await send("Page.captureScreenshot", { format: "png" }, sessionId)).data, "base64") };
  }

  const close = async () => {
    const gone = new Promise((done) => chrome.once("exit", done));
    chrome.kill();
    await gone;
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  return { open, close };
}
