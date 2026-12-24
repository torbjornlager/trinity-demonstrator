const pw = require("playwright"),
  assert = require("node:assert/strict");
assert(["chrome", "webkit"].includes(process.argv[2]));
const home = "http://localhost:36492";
const launch = (kind) =>
  kind === "chrome"
    ? pw.chromium.launch({ channel: "chrome" })
    : require(process.env.WEBKIT_DRIVER || "playwright").webkit.launch();
const ready = (p) =>
  p.waitForFunction(
    () =>
      window.jQuery &&
      document.querySelector(".wps-terminal-host .cmd") &&
      /^(Ready|More answers)/.test(
        document.querySelector("#terminal-state")?.textContent,
      ),
  );
const run = (p, q) =>
  p.evaluate((q) => {
    const t = jQuery(".wps-terminal-host").terminal();
    t.clear();
    t.exec(q);
  }, q);
const output = (p) =>
  p.evaluate(() => jQuery(".wps-terminal-host").terminal().get_output());
async function query(p, q, re) {
  await run(p, q);
  await p.waitForTimeout(500);
  await ready(p);
  const o = await output(p);
  console.log(q, o.slice(-150));
  assert.match(o, re);
}
async function flow(kind) {
  const b = await launch(kind);
  console.log(kind, b.version());
  const errors = [];
  try {
    const c = await b.newContext();
    c.setDefaultTimeout(12000);
    c.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
    await c.addInitScript(
      () =>
        location.protocol === "http:" &&
        localStorage.setItem("wps.welcomeDismissed", "1"),
    );
    const p = await c.newPage();
    await p.goto(home + "/studio");
    await ready(p);
    await run(p, "member(X,[ruby,opal,jade]).");
    await p.waitForFunction(() =>
      jQuery(".wps-terminal-host").terminal().get_prompt().includes("X = ruby"),
    );
    assert.match(
      await p.evaluate(() =>
        jQuery(".wps-terminal-host").terminal().get_prompt(),
      ),
      /X = ruby/,
    );
    await p.click("#terminal-next");
    await p.waitForFunction(() =>
      jQuery(".wps-terminal-host").terminal().get_prompt().includes("X = opal"),
    );
    await p.click("#terminal-stop");
    await ready(p);
    await p.click("#node-menu");
    const link = p.locator('#node-menu-list a[href*="3061/studio"]');
    await link.waitFor();
    console.log(await link.getAttribute("href"));
    const [n] = await Promise.all([c.waitForEvent("page"), link.click()]);
    await ready(n);
    console.log(await n.innerText("#node-menu"));
    await run(n, "sleep(60).");
    await n.click("#terminal-abort");
    await ready(n);
    assert.match(await output(n), /aborted/i);
    await n.click("#node-menu");
    await n.getByText("Reconnect", { exact: true }).click();
    await n.waitForTimeout(800);
    await ready(n);
    await query(n, "X is 5*9.", /45/);
    const h = await c.newPage();
    await h.goto(home + "/discovery-hub");
    await h.click('#network .net-node[data-key="node:beta"]');
    await h
      .getByText("http://localhost:3062", { exact: true })
      .first()
      .waitFor({ state: "attached" });
    const addr = await h.locator(".place:visible").first().textContent();
    console.log("discovered", addr);
    assert.equal(addr, "http://localhost:3062");
    await p.bringToFront();
    await p.click("#node-menu");
    const [d] = await Promise.all([
      c.waitForEvent("page"),
      p.locator('#node-menu-list a[href="' + addr + '/studio"]').click(),
    ]);
    await ready(d);
    console.log(d.url());
    await query(d, "X is 6*9.", /54/);
    assert.deepEqual(errors, []);
    console.log("PASS");
  } finally {
    console.log("page errors", errors);
    await b.close();
  }
}
module.exports = { launch, home, ready, run };
if (require.main === module)
  flow(process.argv[2]).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
