import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
const bundle = readFileSync("ios/AntonCheat/AntonCheat.js", "utf8");
const dom = new JSDOM(`<!DOCTYPE html><html><body></body></html>`, { url: "https://anton.app/", pretendToBeVisual: true, runScripts: "outside-only" });
const w = dom.window;
w.eval(bundle);
await new Promise(r => setTimeout(r, 100));
const api = w.__amethyst;
// scalar storage with a coin key
w.localStorage.setItem("user.coins", "7");
console.log("scalar ->", w.localStorage.getItem("user.coins"));
// profile with gambeson-style nested numbers
w.localStorage.setItem("anton-user", JSON.stringify({ data: { user: { id: 4, coins: 9, xp: 33 } } }));
console.log("nested ->", w.localStorage.getItem("anton-user"));
// cosmetics array top-level under a cosmetics key
w.localStorage.setItem("anton.cosmetics", JSON.stringify([
  { id: "s1", price: 10, owned: false },
  { id: "s2", priceCoins: 50, isUnlocked: false, locked: true }
]));
const before = JSON.parse(w.localStorage.getItem("anton.cosmetics"));
api.state.settings.unlockCosmetics = true;
api.unlockAll(true);
const after = JSON.parse(w.localStorage.getItem("anton.cosmetics"));
console.log("items ->", JSON.stringify(after));
