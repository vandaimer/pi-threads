import { featureModules } from "./tests/fixtures.mjs";
// Real React controls and portals with synthetic Pi host markup and holds.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const base = process.env.PI_ROAM_ROOT;
const require = createRequire(base + "/apps/roam/package.json");
const { chromium } = process.env.PLAYWRIGHT_ENTRY
  ? await import(process.env.PLAYWRIGHT_ENTRY)
  : await import("playwright");
const { build } = require("esbuild");
const a = "00000000-0000-7000-8000-000000000001",
  b = "00000000-0000-7000-8000-000000000002";
const { checkValue, SessionId } = await import(base + "/apps/roam/dist/src/api/v1/index.js");
for (const id of [a, b]) assert.equal(checkValue(SessionId, id), undefined);
const mocks = [
  // Other registered controls are linked but not mounted by this rail/inline probe.
  "export const githubTags=[],parse=()=>{},repairOpenEnd=()=>{},Button=()=>null,useSessionModels=()=>{},AutoAwesomeIcon=()=>null,SwitchRow=()=>null;",
  'export {createPortal} from "react-dom";export default {};',
  'import {createElement as el} from "react";',
  'export const ChevronRightIcon=()=>el("svg"),KeyboardArrowDownIcon=ChevronRightIcon,SubdirectoryArrowRightIcon=ChevronRightIcon;',
  'export const WorkingMark=({working})=>el("span",{"data-working":working});',
  "export const SessionId={},Threads={},checkValue=()=>undefined;",
  'export const useMe=()=>({kind:"person",person:"fixture"});',
  'export const useSessionSide=()=>({area:"test"});',
  'export const useHeld=()=>({kind:"ready",held:{can:{send:{branch:async args=>{window.calls.push(args);return "30"}}}}});',
  'export const useAction=()=>({run:async f=>({kind:"done",value:await f({})})});',
  'import {createThreadStatus} from "./features-web.tsx";export const Menu={},CheckIcon=ChevronRightIcon,uuidv7=()=>"",Composer={};',
  'export const useThreads=session=>({items:[{conversation:"17",parent:"1",at:10,last:12,lastAnswer:12,answeredAt:100,count:2,busy:true,title:session.endsWith("1")?"Alpha "+"long ".repeat(20):"Beta"},{conversation:"18",parent:"1",at:99,last:100,lastAnswer:0,answeredAt:0,count:1,title:"Other"}],status:createThreadStatus?.(session,()=>{})?.snapshot(),loading:false});',
].join("\n");
const contents = [
  'import {createRoot} from "react-dom/client";',
  'import {useEffect,useState} from "react";',
  'import {Inline,Rail,useSelection,useActiveThread} from "./inline.tsx";',
  "window.calls=[];window.opens=0;",
  'function Head({session}){const requested=useSelection(session,"fixture");',
  "const [selected,select]=useState();useEffect(()=>select(requested),[requested]);",
  'useActiveThread(session,"fixture",selected?.conversation);window.backToList=()=>select(undefined);',
  'return <><Inline session={session} conversation="1" show={()=>window.opens++}/><output>{selected?.at}</output></>;}',
  "let rail,head;",
  'window.mount=()=>{rail=createRoot(document.querySelector("#rail"));rail.render(<Rail/>);window.switchTo("' +
    a +
    '")};',
  'window.switchTo=session=>{head?.unmount();document.querySelector("#session").dataset.codingSession=session;',
  'head=createRoot(document.querySelector("#head"));head.render(<Head session={session}/>)};',
  "window.stopTest=()=>{head.unmount();rail.unmount()};window.mount();",
].join("\n");
const result = await build({
  tsconfigRaw: {},
  stdin: { resolveDir: process.cwd(), loader: "tsx", contents },
  write: false,
  outdir: "out",
  jsx: "automatic",
  bundle: true,
  nodePaths: [base + "/node_modules"],
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "fixture",
      setup(b) {
        b.onResolve({ filter: /^(@earendil-works\/|(?:\.\.?\/)+(contract|catalog)\.)/ }, () => ({
          path: "host",
          namespace: "fixture",
        }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: mocks, resolveDir: process.cwd() }));
      },
    },
  ],
});
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (err) => {
    errors.push(err.message);
    console.error(err.message);
  });
  page.setDefaultTimeout(3000);
  const rail = (id) =>
    '<li data-coding-item-of="session" data-coding-item="' +
    id +
    '"><a href="#' +
    id +
    '" data-coding-row="' +
    id +
    '" onclick="window.switchTo(this.dataset.codingRow)">Row</a></li>';
  const row = (n, tag) =>
    '<div data-row-key="e:' + n + '" data-scroll-anchor="entry:' + n + '"><div ' + tag + ">Same text</div></div>";
  await page.setContent(
    [
      '<nav style="width:220px" data-coding-rail="root"><span id="rail"></span><ul>',
      rail(a),
      rail(b),
      '<li data-coding-item-of="place" data-coding-item="other">Place</li></ul></nav>',
      '<div id="session"><div id="head"></div><section data-transcript="1">',
      row(10, 'data-transcript-user="own"'),
      row(11, 'data-transcript-user="person"'),
      '<div data-row-key="answer:100" data-scroll-anchor="entry:12"><span data-scroll-anchor="answer:100"></span><article data-transcript-answer="final">Same text</article></div>',
      row(13, 'data-transcript-user="agent"'),
      row(14, 'data-transcript-answer="note"'),
      '<div id="stream" data-row-key="answer:101" data-scroll-anchor="answer:101"><article data-transcript-answer="note"></article></div>',
      '</section><section data-transcript="17">',
      row(10, 'data-transcript-user="own"'),
      "</section></div>",
    ].join(""),
  );
  await page.addStyleTag({ content: result.outputFiles.find((f) => f.path.endsWith(".css")).text });
  await page.addScriptTag({ content: result.outputFiles.find((f) => f.path.endsWith(".js")).text });
  const count = async (selector, n) =>
    page.waitForFunction(([q, n]) => document.querySelectorAll(q).length === n, [selector, n]);
  const slot = "[data-pi-threads-slot]";
  await count("section button", 3);
  await count("nav " + slot, 2);
  assert.match(await page.locator('[data-scroll-anchor="entry:10"] button').innerText(), /2 replies/);
  await page.locator('[data-scroll-anchor="entry:11"] button').click();
  await page.waitForFunction(() => document.querySelector("output").textContent === "11");
  await page.locator('[data-scroll-anchor="entry:12"] button').click();
  await page.waitForFunction(() => document.querySelector("output").textContent === "12");
  assert.deepEqual(await page.evaluate(() => window.calls), [
    { parent: "1", at: 11 },
    { parent: "1", at: 12 },
  ]);
  await page.evaluate(() => {
    const stream = document.querySelector("#stream");
    stream.dataset.scrollAnchor = "entry:15";
    stream.firstChild.dataset.transcriptAnswer = "final";
  });
  await count("section button", 4);
  await page.evaluate(() => {
    document.querySelector("#stream").remove();
    const row = document.querySelector('[data-scroll-anchor="entry:11"]');
    row.replaceWith(row.cloneNode(false));
  });
  await count("section button", 2);
  console.log(
    "OK: repeated text, user/answer IDs, no nested thread or intermediate control, stream commit and row replacement",
  );
  const selected = 'nav button[aria-current="page"]';
  const alpha = page.locator('nav button[title^="Alpha"]');
  await count("section [data-working]", 1);
  await count("nav [aria-expanded] svg", 2);
  assert.ok(
    await alpha.evaluate((button) => {
      const name = button.firstElementChild;
      return name.scrollWidth > name.clientWidth && button.title === name.textContent;
    }),
  );
  for await (const { module } of featureModules("tests/*.browser.mjs"))
    await module.default({ page, alpha, locale: "en-US" });
  await alpha.press("Enter");
  await count(selected + '[title^="Alpha"]', 1);
  await page.getByText("Other", { exact: true }).click();
  await count(selected + '[title="Other"]', 1);
  await page.evaluate(() => window.backToList());
  await count(selected, 0);
  await page.locator('[data-populated="true"]').click();
  await count(selected + '[title^="Alpha"]', 1);
  await page.waitForFunction(() => document.querySelector("output").textContent === "10");
  assert.equal((await page.evaluate(() => window.calls)).length, 2);
  await page
    .locator('[data-coding-item="' + b + '"] button')
    .first()
    .click();
  await page.getByText("Beta", { exact: false }).click();
  await page.waitForFunction(
    (id) =>
      document.querySelector("#session").dataset.codingSession === id &&
      document.querySelector("output").textContent === "10",
    b,
  );
  await count(selected + '[title="Beta"]', 1);
  await count(selected, 1);
  assert.equal(await page.evaluate(() => window.opens), 6);
  await page.evaluate(() => window.switchTo(document.querySelector("#session").dataset.codingSession));
  await count(selected, 0);
  console.log("OK: two session trees, direct and cross-session opening through a simulated host link");
  await page.evaluate(() => window.stopTest());
  await count(slot, 0);
  await page.evaluate(() => {
    const data = new Map([["pithreads.core.language:fixture", "pt-BR"]]);
    Object.defineProperty(window, "localStorage", {
      value: {
        getItem: (key) => data.get(key) ?? null,
        setItem: (key, value) => data.set(key, value),
        removeItem: (key) => data.delete(key),
      },
    });
    window.mount();
  });
  await count(slot, 4);
  await count('section [aria-label="Em andamento"] [data-working]', 1);
  assert.match(await page.locator('[data-populated="true"]').innerText(), /2 respostas/);
  for await (const { module } of featureModules("tests/*.browser.mjs"))
    await module.default({ page, alpha, locale: "pt-BR" });
  await page.evaluate(() => window.stopTest());
  await count(slot, 0);
  assert.deepEqual(errors, []);
  console.log("OK: unmount, remount, final cleanup, no browser errors");
} finally {
  await browser.close();
}
