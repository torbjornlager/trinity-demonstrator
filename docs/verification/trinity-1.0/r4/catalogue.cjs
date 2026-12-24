const charts = [
  "interrupted",
  "s211|,f",
  "fear|fleeing",
  "Heardatick!",
  "PingPong",
  "s1c3|s2c3|,f",
  "Performingopen.Performingclose.",
  "p(a,d)",
  "true.5",
  "browser_shared_db|done",
  "Youwantabigredbox!",
  "Youwantasmallredbox!",
  "ReceivedPong",
  "[q(a)][q(b)][q(c)][q(d)]",
];
const expected = [
  "Queens=[1,5,8,6,3,7,2,4]",
  "Tree=s(",
  "yes.true",
  "N=1|N=2",
  "R2=ok(milk)|R2=ok(meat)",
  "Pingfinished.|Pongfinished.",
  "Hello,Alice!|Goodbye,Bob!",
  "Messages=[high,high,low,low]",
  "Alarmringing!",
  "Alive=[",
  "Ringshutdown.",
  "Diningroomclosed.",
  "X=a,|Y=b,|Z=c.",
  "Shellgotsocrates|Shellgotplato",
  "Msg=success(|,a,true)|,b,true)",
  "Response=ok(milk)",
  "X=a",
  "Proof=mortal(socrates)",
  "Answer=success([a],false)",
  "A1:|A2:|true.",
];
const { launch, home, run, ready } = require("./flow.cjs"),
  assert = require("node:assert/strict"),
  prog = require(
    require("node:path").resolve(
      process.env.TRINITY_ROOT,
      "web/vendor/wp-client/program-examples.js",
    ),
  );
const plans = {
  4: [0, 1, 1, 2],
  5: [0, 1, 2, 3, 4, 5],
  7: [4],
  8: [0, 1],
  9: [0, 1, 2, 3],
  10: [0, 1, 2, 3],
  14: [0, 1, 2, 3, 6],
  15: [0, 1, 2, 3],
  16: [0, 1, 2],
  18: [1],
};
const events = {
  1: ["play", "pause"],
  2: ["g", "h"],
  3: ["e"],
  6: ["e", "e", "e"],
  7: ["command(open)", "command(close)", "initialised"],
  9: ["integers([25,10,15,30])"],
  11: ["input([a, red, box])", "input([big])"],
  12: ["says(color(red))", "says(size(small))"],
};
async function test(b, id) {
  const chart = id.startsWith("sxml"),
    n = +id.slice(-2),
    p = await b.newPage();
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => {
    process.exitCode = 1;
    console.log(id, "PAGEERROR", e.message);
  });
  try {
    await p.addInitScript(() => {
      if (location.protocol === "http:")
        localStorage.setItem("wps.welcomeDismissed", "1");
    });
    const endpoint = "http://localhost:3061";
    await p.goto(
      (!chart && [17, 19].includes(n)
        ? endpoint + "/studio?node=swi-wasm"
        : home + "/studio") +
        "#" +
        id,
    );
    await ready(p);
    await p.waitForFunction(
      ([num, ext]) => {
        let s = document.querySelector("#filename").textContent;
        return s.startsWith(num + " ") && s.endsWith(ext);
      },
      [id.slice(-2), chart ? ".xml" : ".pl"],
    );
    let src = await p.evaluate(() =>
      document.querySelector(".source-pane .CodeMirror").CodeMirror.getValue(),
    );
    if (!chart && [17, 19].includes(n)) {
      src = src.replace(/https:\/\/n\d.elfenbenstornet.se/g, endpoint);
      await p.evaluate(
        (s) =>
          document
            .querySelector(".source-pane .CodeMirror")
            .CodeMirror.setValue(s),
        src,
      );
    }
    const qs = chart
      ? ["spawn", ...(events[n] || []).map((ev) => "$Pid ! " + ev + ".")]
      : (plans[n] || [0]).map((i) => prog.queries(src)[i].query);
    let observed = "";
    for (const [i, q] of qs.entries()) {
      if (q === "spawn") {
        await p.waitForFunction(() => !window.webPrologStudio.spawnBlocked);
        await p.click("#terminal-queries");
        await p.locator("#query-menu [role=menuitem]").first().click();
      } else await run(p, q.replace(/\s+/g, " "));
      if (!chart && n === 3)
        for (const text of ["feathers", "tweet", "small"]) {
          await p.waitForFunction(
            (t) =>
              document.querySelector("#terminal-state").textContent ===
                "Waiting for input" &&
              document.querySelector("#terminal").innerText.includes(t),
            text,
          );
          await p.keyboard.type("yes.");
          await p.keyboard.press("Enter");
        }
      await p.waitForTimeout(
        chart ? ([5, 13, 14].includes(n) ? 3000 : 1000) : 450,
      );
      await p.waitForFunction(
        () =>
          /^(Ready|More answers)/.test(
            document.querySelector("#terminal-state").textContent,
          ),
        null,
        { timeout: n === 12 ? 65000 : 12000 },
      );
      // The terminal becomes ready before asynchronous actor output arrives.
      const marker = chart
        ? { 4: "Heardatick!", 5: "PingPong", 13: "ReceivedPong", 14: "[q(d)]" }[
            n
          ]
        : n === 9 && i === 2
          ? "Alarmringing!"
          : n === 6
            ? "Pongfinished."
            : null;
      if (marker)
        await p.waitForFunction(
          (text) =>
            document
              .querySelector("#terminal")
              .innerText.replace(/\s/g, "")
              .includes(text),
          marker,
        );
      const res = await p.evaluate(() => [
        document.querySelector("#terminal").innerText.slice(-1600),
        [...document.querySelectorAll("#chart svg.chart g.state.active")].map(
          (e) => e.getAttribute("data-state"),
        ),
      ]);
      // Spawn output can interleave with the four ordered chart replies.
      const text = res[0].split("Clipboard")[0].replace(/\s/g, "");
      observed +=
        (chart && n === 14 ? text.replace(/Pid=\d+\./g, "") : text) +
        "," +
        res[1].join(",") +
        ";";
    }
    for (const token of (chart ? charts : expected)[n - 1].split("|"))
      assert(observed.includes(token), "Missing " + token);
    console.log(id, "PASS");
  } catch (e) {
    process.exitCode = 1;
    console.log(
      id,
      "FAIL",
      e.message.slice(0, 125),
      await p
        .locator("#terminal")
        .innerText({ timeout: 800 })
        .then((x) => x.slice(-100))
        .catch(() => ""),
    );
  } finally {
    await p.close();
  }
}
(async () => {
  let b = await launch(process.argv[2]);
  try {
    let ids = process.argv.slice(3);
    if (!ids.length)
      ids = Array.from(
        { length: 34 },
        (_, i) =>
          (i >= 20 ? "sxml-" : "") + String((i % 20) + 1).padStart(2, "0"),
      );
    while (ids.length)
      await Promise.all(ids.splice(0, 2).map((id) => test(b, id)));
  } finally {
    await b.close();
  }
})();
