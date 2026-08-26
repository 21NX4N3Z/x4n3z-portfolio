/* runtime smoke test: run the built page's inline script under jsdom
   and exercise terminal, dossier, fx switch, konami */
import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";

const html = readFileSync("dist/index.html", "utf-8");
const errors = [];
const dom = new JSDOM(html, {
  runScripts: "dangerously",
  resources: undefined, /* do NOT load scene.js / CDN — unit-test page script only */
  pretendToBeVisual: true,
  url: "http://localhost:4173/",
  beforeParse(window) {
    /* jsdom gaps — every real browser has these */
    window.matchMedia = (q) => ({
      matches: false, media: q,
      addEventListener() {}, removeEventListener() {},
      addListener() {}, removeListener() {}, onchange: null, dispatchEvent() { return false; },
    });
    window.IntersectionObserver = class {
      constructor(cb) { this.cb = cb; }
      observe() {} unobserve() {} disconnect() {}
    };
    window.scrollTo = () => {};
    /* jsdom has <dialog> but no showModal/close */
    const DP = window.HTMLDialogElement && window.HTMLDialogElement.prototype;
    if (DP && !DP.showModal) {
      DP.showModal = function () { this.setAttribute("open", ""); };
      DP.close = function () { this.removeAttribute("open"); };
    }
  },
});
const { window } = dom;
const { document } = window;
window.addEventListener("error", (e) => errors.push(String(e.message)));

const results = [];
function check(name, ok, extra = "") {
  results.push(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  (" + extra + ")" : ""}`);
}

await new Promise((r) => setTimeout(r, 1200)); /* let typewriter tick */

/* 1. boot lines rendered */
const outText = () => document.getElementById("tout").textContent;
check("terminal boot", outText().includes("portfolio OS v2.0"));

/* 2. typewriter produced characters */
check("typewriter running", document.getElementById("typed").textContent.length > 0,
  JSON.stringify(document.getElementById("typed").textContent));

/* 3. counters still at 0 before scroll */
check("counters idle pre-scroll", [...document.querySelectorAll("[data-count]")].every((el) => el.textContent === "0"));

/* helper to submit a command like a real user */
function submit(cmd) {
  const input = document.getElementById("tin");
  const form = document.getElementById("tform");
  input.value = cmd;
  form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
}

/* 4. help command */
submit("help");
check("cmd help", outText().includes("commands:") && outText().includes("overdrive"));

/* 5. whoami */
submit("whoami");
check("cmd whoami", outText().includes("BlackPearl FSAE Frame & Body lead"));

/* 6. projects listing */
submit("projects");
check("cmd projects", outText().includes("eco-forge") && outText().includes("cost-web"));

/* 7. open via command -> dialog opens populated */
submit("open bp18");
const dlg = document.getElementById("dossier");
check("cmd open bp18 -> dialog open", dlg.open);
check("dialog title filled", document.getElementById("dos-title").textContent === "BP18 Dashboard");
check("dialog points filled", document.querySelectorAll("#dos-points li").length === 3);

/* 8. close button inside dialog */
const closeBtn = dlg.querySelector(".dos-links button");
closeBtn.click();
check("dialog closes", !dlg.open);

/* 9. unknown project error path */
submit("open nope");
check("cmd open unknown -> error line", outText().includes("unknown project"));

/* 10. card button opens dossier directly */
document.querySelector('[data-open="eco-forge"]').click();
check("card click -> eco-forge dossier", dlg.open && document.getElementById("dos-title").textContent === "EcoForge");
check("live-site link present", !!dlg.querySelector('a[href="https://eco-forge.vercel.app"]'));
dlg.close();

/* 11. unknown command */
submit("sudo make me a sandwich");
check("unknown cmd message", outText().includes("command not found"));

/* 12. clear */
submit("clear");
check("cmd clear", outText() === "");

/* 13. FX switch toggles aria state + body flag */
const fx = document.getElementById("fx");
fx.click();
check("fx switch -> OFF", fx.getAttribute("aria-checked") === "false" && document.body.dataset.fx === "off"
  && fx.textContent.includes("OFF"));
fx.click();
check("fx switch -> ON", fx.getAttribute("aria-checked") === "true" && document.body.dataset.fx !== "off");

/* 14. konami sequence fires overdrive toast */
const seq = ["ArrowUp","ArrowUp","ArrowDown","ArrowDown","ArrowLeft","ArrowRight","ArrowLeft","ArrowRight","b","a"];
seq.forEach((k) => window.dispatchEvent(new window.KeyboardEvent("keydown", { key: k, bubbles: true })));
check("konami -> toast", document.getElementById("toast").classList.contains("show")
  && document.getElementById("toast").textContent.toUpperCase().includes("OVERDRIVE"));
/* partial reset check */
window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "x", bubbles: true }));

/* 15. no runtime errors during the whole session */
check("zero js errors", errors.length === 0, errors.join(" | ").slice(0, 120));

console.log(results.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
