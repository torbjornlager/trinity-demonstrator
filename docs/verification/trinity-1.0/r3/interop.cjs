const { spawn } = require("node:child_process");
const { chromium } = require("playwright");
const { createInterface } = require("node:readline");
const assert = require("node:assert/strict");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function run() {
  const goal =
    "use_module(library(socket)),tcp_socket(S),tcp_bind(S,ip(127,0,0,1):Port),tcp_listen(S,128),format(atom(Origin),'http://127.0.0.1:~d',[Port]),node(Port,[tcp_socket(S),profile(actor),sandbox(blacklist),auth(open),ws_allowed_origins([Origin])]),writeln(Origin),flush_output,repeat,read(stats),aggregate_all(count,actors:pid_thread(_,_),N),writeln(N),flush_output,fail";
  const proc = spawn(
    "swipl",
    [
      "-q",
      "-f",
      "none",
      "-g",
      "[demonstrator_startup],demonstrator_startup:load_native(user)," + goal,
    ],
    { cwd: process.argv[2], stdio: ["pipe", "pipe", "inherit"] },
  );
  const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
  async function count() {
    proc.stdin.write("stats.\n");
    return Number((await lines.next()).value);
  }
  let browser;
  const timer = setTimeout(() => proc.kill("SIGKILL"), 60000);
  try {
    const origin = (await lines.next()).value;
    assert.match(origin, /^http:/);
    browser = await chromium.launch({ channel: "chrome" });
    for (const mode of ["worker", "main"]) {
      const p = await browser.newPage();
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(origin + "/version");
      await p.addScriptTag({ url: origin + "/swi_wasm_actor_worker.js" });
      await p.addScriptTag({ url: origin + "/vendor/swi-wasm-node.js" });
      const before = await count();
      const result = await p.evaluate(async (mode) => {
        const url = location.origin;
        const n = (window.testSession = SwiWasmNode.create({
          mode,
          workerUrl: url + "/swi_wasm_actor_worker.js",
          engineUrl: url + "/swipl-bundle.js",
          prologBaseUrl: url + "/wasm/",
          sharedDatabaseUrl: null,
        }));
        await n.open();
        const version = await n.query("current_prolog_flag(version,V)");
        const reply = await n.query(
          "self(Me),spawn(receive({ping(From,X)->From ! pong(X),receive({stop->true})}),P,[node('" +
            url +
            "')]),P ! ping(Me,42),receive({pong(Y)->true;after(5)->fail})",
        );
        return [version.data[0].V, reply];
      }, mode);
      assert.equal(Number(result[0]), 110004);
      assert.equal(Number(result[1].data[0].Y), 42);
      const live = await count();
      assert.equal(live, before + 1);
      await p.evaluate(() => testSession.dispose());
      let after;
      for (let i = 0; i < 50; i++) {
        await wait(100);
        after = await count();
        if (after === before) break;
      }
      console.log({
        mode,
        version: result[0],
        pong: result[1].data[0].Y,
        before,
        live,
        after,
      });
      assert.equal(after, before);
      assert.deepEqual(errors, []);
      await p.close();
    }
  } finally {
    clearTimeout(timer);
    proc.kill("SIGKILL");
    if (browser) await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
