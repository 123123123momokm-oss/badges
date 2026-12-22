// theme.js — design tokens engine. Loaded first on every page.
// Reads the theme saved by the admin (cached locally for instant paint) and turns it into CSS variables.
(function(){
"use strict";
var API = "https://ppcglbgcaqgjmapyyxae.supabase.co/functions/v1/smooth-action";
var CACHE_KEY = "ui_theme_v1";

var FONTS = {
  "Cairo": "Cairo:wght@400;600;700;800",
  "IBM Plex Sans Arabic": "IBM+Plex+Sans+Arabic:wght@400;600;700",
  "Tajawal": "Tajawal:wght@400;700;800",
  "Noto Sans Arabic": "Noto+Sans+Arabic:wght@400;600;700;800"
};

var BASE = {
  v: 1, preset: "medical", mode: "light", layout: "top",
  colors: { primary:"#0b6e8a", secondary:"#2e7d9a", bg:"#f3f6f8", card:"#ffffff", text:"#17262e", muted:"#62757f",
            button:"#0b6e8a", ok:"#1e8449", err:"#c0392b", warn:"#b9770e", border:"#d5dfe4" },
  font:  { family:"Cairo", scale:1, headWeight:"700" },
  shape: { radiusCard:16, radiusBtn:12, shadow:1, density:"normal", header:"solid", table:"lines", stat:"plain", list:"cards", card:"solid" }
};

function clone(o){ return JSON.parse(JSON.stringify(o)); }
function merge(a, b){ // deep merge b into a copy of a
  var r = clone(a); if(!b) return r;
  Object.keys(b).forEach(function(k){
    if(b[k] && typeof b[k] === "object" && !Array.isArray(b[k])) r[k] = merge(r[k] || {}, b[k]); else r[k] = b[k];
  });
  return r;
}

var PRESETS = {
  medical: { name:"Medical Corporate", desc:"هوية المستشفى الحالية: أزرق مخضر هادئ", theme:{} },
  enterprise: { name:"Enterprise Professional", desc:"رسمي وجاد: كحلي وشريط جانبي", theme:{
    layout:"sidebar", colors:{ primary:"#1f4e79", secondary:"#5b7c99", button:"#1f4e79", bg:"#f4f6f9", text:"#1b2733", muted:"#5f6f7e", border:"#d9e0e7" },
    font:{ family:"IBM Plex Sans Arabic", headWeight:"600" },
    shape:{ radiusCard:8, radiusBtn:6, shadow:1, header:"solid", table:"lines", stat:"outlined", density:"normal" } } },
  minimal: { name:"Modern Minimal", desc:"خفيف ونظيف بدون ظلال", theme:{
    colors:{ primary:"#111827", secondary:"#6b7280", button:"#111827", bg:"#fafafa", text:"#111827", muted:"#6b7280", border:"#e5e7eb" },
    font:{ family:"Tajawal", headWeight:"700" },
    shape:{ radiusCard:12, radiusBtn:10, shadow:0, header:"light", table:"lines", stat:"outlined", list:"flat", density:"comfortable" } } },
  teal: { name:"Premium Teal", desc:"أخضر مزرق فاخر مع لمسة ذهبية", theme:{
    layout:"dashboard", colors:{ primary:"#0f766e", secondary:"#c99a3a", button:"#0f766e", bg:"#f1f7f6", border:"#d3e3e0", warn:"#b7791f" },
    font:{ family:"Noto Sans Arabic", headWeight:"700" },
    shape:{ radiusCard:22, radiusBtn:14, shadow:2, header:"gradient", table:"striped", stat:"accent" } } },
  swiss: { name:"Swiss Modern", desc:"شبكة حادة وزوايا مستقيمة وتباين عالٍ", theme:{
    colors:{ primary:"#c1121f", secondary:"#111111", button:"#111111", bg:"#ffffff", card:"#ffffff", text:"#111111", muted:"#555555", border:"#d9d9d9" },
    font:{ family:"IBM Plex Sans Arabic", headWeight:"700" },
    shape:{ radiusCard:0, radiusBtn:0, shadow:0, header:"light", table:"grid", stat:"outlined", list:"flat", density:"compact" } } },
  dark: { name:"Dark Executive", desc:"داكن فاخر للعمل الطويل", theme:{
    mode:"dark", layout:"sidebar", colors:{ primary:"#c9a227", secondary:"#8a7a45", button:"#c9a227" },
    font:{ family:"Cairo", headWeight:"700" },
    shape:{ radiusCard:12, radiusBtn:8, shadow:2, header:"solid", table:"lines", stat:"accent" } } },
  glass: { name:"Glass & Layered", desc:"طبقات زجاجية شفافة وخلفية متدرجة", theme:{
    layout:"dashboard", colors:{ primary:"#4f46e5", secondary:"#7c3aed", button:"#4f46e5", bg:"#e8ecff", border:"#cfd6f6" },
    font:{ family:"Cairo", headWeight:"700" },
    shape:{ radiusCard:24, radiusBtn:16, shadow:2, header:"glass", table:"lines", stat:"filled", card:"glass" } } }
};

function presetTheme(id){ var p = PRESETS[id] || PRESETS.medical; var t = merge(BASE, p.theme); t.preset = id; return t; }
function normalize(t){ return merge(BASE, t || {}); }

/* ---------- colour maths ---------- */
function hexRgb(h){ h = String(h || "#000000").replace("#", ""); if(h.length === 3) h = h.split("").map(function(c){ return c + c; }).join("");
  var n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbHex(r){ return "#" + r.map(function(v){ v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? "0" : "") + v.toString(16); }).join(""); }
function mix(a, b, t){ var x = hexRgb(a), y = hexRgb(b); return rgbHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]); }
function lum(h){ var c = hexRgb(h).map(function(v){ v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
function contrast(a, b){ var l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }
function onColor(bg){ return contrast(bg, "#ffffff") >= contrast(bg, "#111111") ? "#ffffff" : "#111111"; }
function rgba(h, a){ var c = hexRgb(h); return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
function ensure(fg, bg, min){ // make fg readable on bg by moving it toward white or black
  var dark = lum(bg) < 0.4, t = 0, c = fg;
  while(contrast(c, bg) < min && t < 1){ t += 0.08; c = mix(fg, dark ? "#ffffff" : "#000000", t); }
  return c;
}

/* ---------- theme -> CSS variables ---------- */
function systemDark(){ try{ return window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches; }catch(e){ return false; } }
function resolveDark(t){ return t.mode === "dark" || (t.mode === "system" && systemDark()); }

function vars(t){
  var c = t.colors, dark = resolveDark(t), v = {};
  var bg, card, tx, mu, bd, p, s, ok, err, warn, btn;
  if(dark){
    bg = "#0f1720"; card = "#17212b"; tx = "#e8eef2"; mu = "#9aa9b4"; bd = "#2b3a47";
    p = ensure(c.primary, card, 3.2); s = ensure(c.secondary, card, 3); btn = ensure(c.button, card, 3);
    ok = ensure(c.ok, card, 4); err = ensure(c.err, card, 4); warn = ensure(c.warn, card, 4);
  }else{
    bg = c.bg; card = c.card; tx = c.text; mu = c.muted; bd = c.border;
    p = c.primary; s = c.secondary; btn = c.button; ok = c.ok; err = c.err; warn = c.warn;
  }
  var pd = dark ? mix(p, "#000000", 0.25) : mix(p, "#000000", 0.28);
  v["--p"] = p; v["--pd"] = pd; v["--s"] = s; v["--bg"] = bg; v["--card"] = card; v["--tx"] = tx; v["--mu"] = mu; v["--bd"] = bd;
  v["--ok"] = ok; v["--err"] = err; v["--warn"] = warn;
  v["--ok-soft"] = mix(ok, card, dark ? 0.82 : 0.88); v["--err-soft"] = mix(err, card, dark ? 0.82 : 0.88); v["--warn-soft"] = mix(warn, card, dark ? 0.82 : 0.86);
  v["--btn"] = btn; v["--btn-tx"] = onColor(btn);
  v["--surf2"] = dark ? mix(card, "#ffffff", 0.08) : mix(p, "#ffffff", 0.9);
  v["--surf2-tx"] = dark ? mix(p, "#ffffff", 0.45) : mix(p, "#000000", 0.35);
  var hb = dark ? mix(card, p, 0.3) : mix(p, "#000000", 0.38);
  v["--hdr-bg"] = hb; v["--hdr-tx"] = onColor(hb);
  v["--glass"] = rgba(card, dark ? 0.62 : 0.62);
  v["--r-card"] = t.shape.radiusCard + "px"; v["--r-btn"] = t.shape.radiusBtn + "px"; v["--r-input"] = Math.min(t.shape.radiusBtn, 12) + "px";
  var sh = [ "none", "0 2px 12px rgba(0,0,0,.08)", "0 8px 26px rgba(0,0,0,.14)", "0 14px 40px rgba(0,0,0,.24)" ][Math.round(t.shape.shadow)] || "none";
  v["--shadow"] = dark && sh !== "none" ? sh.replace(/rgba\(0,0,0,([\d.]+)\)/, function(m, a){ return "rgba(0,0,0," + Math.min(0.6, a * 2.2) + ")"; }) : sh;
  v["--font"] = "'" + t.font.family + "', system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif";
  v["--fs"] = Math.round(16 * t.font.scale * 10) / 10 + "px";
  v["--head-w"] = t.font.headWeight;
  v["--pad"] = { compact:"0.78", normal:"1", comfortable:"1.22" }[t.shape.density] || "1";
  return { vars: v, dark: dark };
}

function ensureFont(family){
  if(!FONTS[family] || document.querySelector('link[data-theme-font="' + family + '"]')) return;
  var l = document.createElement("link"); l.rel = "stylesheet"; l.setAttribute("data-theme-font", family);
  l.href = "https://fonts.googleapis.com/css2?family=" + FONTS[family] + "&display=swap"; document.head.appendChild(l);
}

// el = element that receives the tokens (the page, or a preview box)
function apply(theme, el){
  var t = normalize(theme); el = el || document.documentElement;
  var r = vars(t);
  Object.keys(r.vars).forEach(function(k){ el.style.setProperty(k, r.vars[k]); });
  el.style.colorScheme = r.dark ? "dark" : "light";
  el.setAttribute("data-mode", r.dark ? "dark" : "light");
  el.setAttribute("data-layout", t.layout); el.setAttribute("data-header", t.shape.header);
  el.setAttribute("data-table", t.shape.table); el.setAttribute("data-stat", t.shape.stat);
  el.setAttribute("data-list", t.shape.list); el.setAttribute("data-card", t.shape.card);
  ensureFont(t.font.family);
  return t;
}

/* ---------- loading the saved theme ---------- */
var current = null;
function saveCache(t){ try{ if(t) localStorage.setItem(CACHE_KEY, JSON.stringify(t)); else localStorage.removeItem(CACHE_KEY); }catch(e){} }
function readCache(){ try{ return JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); }catch(e){ return null; } }

function boot(){
  current = apply(readCache() || BASE);                         // instant, from cache
  try{
    fetch(API + "?action=theme", { cache: "no-store" }).then(function(r){ return r.json(); }).then(function(j){
      saveCache(j && j.theme ? j.theme : null);
      current = apply((j && j.theme) || BASE);
    }).catch(function(){});
  }catch(e){}
  try{ if(window.matchMedia) matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function(){ if(current && current.mode === "system") apply(current); }); }catch(e){}
}

window.Theme = { BASE: BASE, PRESETS: PRESETS, FONTS: FONTS, apply: apply, normalize: normalize, presetTheme: presetTheme,
  contrast: contrast, mix: mix, saveCache: saveCache, merge: merge, clone: clone, get current(){ return current; }, set current(v){ current = v; } };
boot();
})();
