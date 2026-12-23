// dash.js — admin dashboard. Real data only (from the dashboard.data API). Charts are plain SVG: no heavy libraries.
(function(){
"use strict";
var NS = "http://www.w3.org/2000/svg";

function sv(tag, attrs){
  var e = document.createElementNS(NS, tag);
  for(var k in (attrs || {})) e.setAttribute(k, attrs[k]);
  for(var i = 2; i < arguments.length; i++){ var c = arguments[i]; if(c == null) continue; e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); }
  return e;
}
function cv(n, d){ return (getComputedStyle(document.documentElement).getPropertyValue(n) || "").trim() || d; }
function colors(){
  var p = cv("--p", "#0b6e8a"), ok = cv("--ok", "#1e8449"), warn = cv("--warn", "#b9770e"), err = cv("--err", "#c0392b"), s = cv("--s", "#2e7d9a");
  var mix = (window.Theme && window.Theme.mix) ? window.Theme.mix : function(a){ return a; };
  return { p:p, ok:ok, warn:warn, err:err, s:s, mix:mix };
}

/* ---------- dates ---------- */
function pad(n){ return (n < 10 ? "0" : "") + n; }
function iso(d){ return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function addDays(d, n){ var x = new Date(d); x.setDate(x.getDate() + n); return x; }
function rangeFor(key, custom){
  var t = new Date(); t.setHours(0, 0, 0, 0);
  if(key === "today") return { from:iso(t), to:iso(t), series_from:iso(addDays(t, -13)), bucket:"day" };
  if(key === "week") return { from:iso(addDays(t, -6)), to:iso(t), series_from:iso(addDays(t, -6)), bucket:"day" };
  if(key === "month"){ var f = new Date(t.getFullYear(), t.getMonth(), 1); return { from:iso(f), to:iso(t), series_from:iso(f), bucket:"day" }; }
  if(key === "year"){ var y = new Date(t.getFullYear(), 0, 1); return { from:iso(y), to:iso(t), series_from:iso(y), bucket:"month" }; }
  if(!custom.from || !custom.to || custom.to < custom.from) return null;
  var days = (new Date(custom.to) - new Date(custom.from)) / 86400000;
  return { from:custom.from, to:custom.to, series_from:custom.from, bucket: days <= 45 ? "day" : (days <= 180 ? "week" : "month") };
}
function labelOf(dstr, bucket){
  var p = dstr.split("-");
  if(bucket === "month") return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString("ar", { month:"short" });
  return p[2] + "/" + p[1];
}
function fmtTime(s){ try{ return new Date(s).toLocaleString("ar", { dateStyle:"medium", timeStyle:"short" }); }catch(e){ return ""; } }
function daysSince(s){ return Math.max(0, Math.floor((Date.now() - new Date(s).getTime()) / 86400000)); }

/* ---------- charts ---------- */
function niceMax(v){ if(v <= 4) return 4; var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10)), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }

function donut(entries, centerText){
  var size = 200, r = 72, c = 2 * Math.PI * r, total = entries.reduce(function(a, e){ return a + e.value; }, 0);
  var svg = sv("svg", { viewBox:"0 0 " + size + " " + size, class:"chart", role:"img", "aria-label":"توزيع الطلبات حسب الحالة", style:"max-width:230px;margin:0 auto;display:block" });
  svg.appendChild(sv("circle", { cx:100, cy:100, r:r, fill:"none", "stroke-width":28, style:"stroke:var(--surf2)" }));
  var off = 0;
  entries.forEach(function(e){
    if(!e.value) return;
    var len = c * e.value / total;
    svg.appendChild(sv("circle", { cx:100, cy:100, r:r, fill:"none", "stroke-width":28, "stroke-dasharray":len + " " + (c - len), "stroke-dashoffset":-off,
      transform:"rotate(-90 100 100)", style:"stroke:" + e.color }, sv("title", {}, e.label + ": " + e.value)));
    off += len;
  });
  svg.appendChild(sv("text", { x:100, y:104, "text-anchor":"middle", style:"fill:var(--tx);font-size:30px;font-weight:700" }, String(centerText)));
  svg.appendChild(sv("text", { x:100, y:124, "text-anchor":"middle", style:"fill:var(--mu);font-size:11px" }, "طلب بالفترة"));
  return svg;
}

function axes(svg, W, H, L, B, max, n, labels, bucket){
  [0, 0.5, 1].forEach(function(f){
    var y = H - B - (H - B - 10) * f;
    svg.appendChild(sv("line", { x1:L, x2:W - 6, y1:y, y2:y, style:"stroke:var(--bd);stroke-width:1" }));
    svg.appendChild(sv("text", { x:L - 5, y:y + 4, "text-anchor":"end", style:"fill:var(--mu);font-size:10px" }, String(Math.round(max * f))));
  });
  var step = Math.max(1, Math.ceil(n / 6));
  labels.forEach(function(lb, i){
    if(i % step !== 0 && i !== n - 1) return;
    var x = L + (W - L - 6) * (n === 1 ? 0.5 : (i + 0.5) / n);
    svg.appendChild(sv("text", { x:x, y:H - 6, "text-anchor":"middle", style:"fill:var(--mu);font-size:10px" }, labelOf(lb, bucket)));
  });
}

function barChart(series, key, color, bucket, readout, unit){
  var W = 340, H = 170, L = 30, B = 22, n = series.length, max = niceMax(Math.max.apply(null, series.map(function(s){ return s[key]; }).concat([1])));
  var svg = sv("svg", { viewBox:"0 0 " + W + " " + H, class:"chart", role:"img" });
  axes(svg, W, H, L, B, max, n, series.map(function(s){ return s.d; }), bucket);
  var slot = (W - L - 6) / n, bw = Math.max(3, Math.min(26, slot * 0.62));
  series.forEach(function(s, i){
    var h = (H - B - 10) * s[key] / max, x = L + slot * i + (slot - bw) / 2, y = H - B - h;
    var r = sv("rect", { x:x, y:y, width:bw, height:Math.max(h, 0), rx:3, style:"fill:" + color + ";cursor:pointer" }, sv("title", {}, labelOf(s.d, bucket) + ": " + s[key]));
    r.addEventListener("click", function(){ readout.textContent = labelOf(s.d, bucket) + " ← " + s[key] + " " + unit; });
    svg.appendChild(r);
  });
  return svg;
}

function lineChart(series, defs, bucket, readout){
  var W = 340, H = 190, L = 30, B = 22, n = series.length;
  var max = niceMax(Math.max.apply(null, [1].concat.apply([], defs.map(function(d){ return series.map(function(s){ return s[d.key]; }); }))));
  var svg = sv("svg", { viewBox:"0 0 " + W + " " + H, class:"chart", role:"img" });
  axes(svg, W, H, L, B, max, n, series.map(function(s){ return s.d; }), bucket);
  var xs = function(i){ return L + (W - L - 6) * (n === 1 ? 0.5 : (i + 0.5) / n); }, ys = function(v){ return H - B - (H - B - 10) * v / max; };
  defs.forEach(function(d){
    var pts = series.map(function(s, i){ return xs(i) + "," + ys(s[d.key]); }).join(" ");
    if(n > 1) svg.appendChild(sv("polyline", { points:pts, fill:"none", "stroke-width":2.5, "stroke-linejoin":"round", "stroke-linecap":"round", style:"stroke:" + d.color }));
    series.forEach(function(s, i){
      var c = sv("circle", { cx:xs(i), cy:ys(s[d.key]), r:n > 30 ? 2 : 3.5, style:"fill:" + d.color + ";cursor:pointer" }, sv("title", {}, labelOf(s.d, bucket) + " — " + d.label + ": " + s[d.key]));
      c.addEventListener("click", function(){ readout.textContent = labelOf(s.d, bucket) + " ← " + d.label + ": " + s[d.key]; });
      svg.appendChild(c);
    });
  });
  return svg;
}

/* ---------- activity descriptions ---------- */
var ACT = {
  TEMPLATE_SAVE:"حفظ تعديلات قالب", TEMPLATE_APPROVE:"اعتماد قالب", TEMPLATE_NEWVERSION:"إنشاء إصدار جديد من قالب", TEMPLATE_ARCHIVED:"أرشفة قالب",
  TEMPLATE_RESTORED:"استعادة قالب مؤرشف", TEMPLATE_DELETE:"حذف قالب", TEMPLATE_ROLLBACK:"الرجوع لإصدار قالب سابق", TEMPLATE_UNAPPROVE:"إلغاء اعتماد قالب",
  TEMPLATE_DEFAULT:"تعيين قالب افتراضي", USER_CREATE:"إنشاء حساب", USER_UPDATE:"تعديل حساب", USER_DELETED:"حذف حساب",
  THEME_SAVED:"تعديل إعدادات التصميم", THEME_RESET:"استعادة التصميم الافتراضي", BADGE_REVOKED:"إلغاء باج", BADGE_REPLACEMENT:"إصدار باج بدل", REPRINT_AUTHORIZED:"تصريح بإعادة طباعة"
};
var STAT_ACT = { READY_TO_PRINT:"إصدار باج", PRINTED:"طباعة باج", DELIVERED:"تسليم باج", RETURNED:"إرجاع طلب للتعديل", REJECTED:"رفض طلب", PENDING_APPROVAL:"اجتاز التدقيق", REVOKED:"إلغاء طلب", EXPIRED:"انتهاء صلاحية باج" };
function describe(a){
  if(a.action === "INSERT") return { ico:"＋", text:"تسجيل موظف جديد" };
  if(a.entity === "employees" && a.action === "UPDATE") return { ico:"✎", text:"تعديل بيانات موظف" };
  if(a.action === "STATUS_CHANGE") return { ico:"●", text:STAT_ACT[a.to_status] || "تحديث حالة طلب" };
  return { ico:"◆", text:ACT[a.action] || a.action };
}

/* ---------- main ---------- */
function render(m, env){
  var h = env.h, api = env.api, toast = env.toast;
  var key = "month", custom = { from:"", to:"" }, busy = false;
  var seg = h("div", { class:"seg" }), customBox = h("div", { class:"row hidden", style:"margin-top:8px" });
  var upd = h("span", { class:"muted" }), refresh = h("button", { class:"btn sm sec", type:"button", text:"⟳ تحديث" });
  var FILTERS = [["today", "اليوم"], ["week", "آخر 7 أيام"], ["month", "هذا الشهر"], ["year", "هذه السنة"], ["custom", "فترة مخصصة"]];
  FILTERS.forEach(function(f){
    var b = h("button", { class:"btn sm " + (f[0] === key ? "" : "sec"), type:"button", text:f[1], "data-k":f[0] });
    b.onclick = function(){ key = f[0]; [].forEach.call(seg.children, function(x){ x.className = "btn sm " + (x.getAttribute("data-k") === key ? "" : "sec"); });
      customBox.classList.toggle("hidden", key !== "custom"); if(key !== "custom") load(); };
    seg.append(b);
  });
  var fromI = h("input", { type:"date", class:"ltr" }), toI = h("input", { type:"date", class:"ltr" });
  var apply = h("button", { class:"btn sm", type:"button", text:"عرض" });
  apply.onclick = function(){ custom.from = fromI.value; custom.to = toI.value; load(); };
  customBox.append(h("div", null, h("label", { text:"من" }), fromI), h("div", null, h("label", { text:"إلى" }), toI), apply);
  refresh.onclick = function(){ load(); };
  var body = h("div");
  m.replaceChildren(h("div", { class:"card noprint" }, h("div", { class:"row", style:"justify-content:space-between" }, seg, h("div", { class:"row", style:"flex:none" }, upd, refresh)), customBox), body);

  function skeleton(){
    var sk = function(hh){ return h("div", { class:"sk", style:"height:" + hh + "px" }); };
    return h("div", null, h("div", { class:"kpis" }, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function(){ return sk(84); })),
      h("div", { class:"bento", style:"margin-top:12px" }, h("div", { class:"s8" }, sk(250)), h("div", { class:"s4" }, sk(250)), h("div", { class:"s6" }, sk(220)), h("div", { class:"s6" }, sk(220))));
  }
  function card(title, sub){ var c = h("div", { class:"card", style:"margin:0" }, h("h2", { text:title })); if(sub) c.append(h("p", { class:"muted", style:"margin:-4px 0 8px", text:sub })); return c; }
  function empty(t){ return h("div", { class:"empty", text:t || "لا توجد بيانات في هذه الفترة" }); }

  function draw(d){
    var C = colors(), per = d.data.period, ex = d.data.expiry, st = d.stats.by_status || {}, n = function(k){ return st[k] || 0; };
    var bucket = d.range.bucket, series = d.data.series || [];
    var issuedAll = Object.keys(d.stats.badges_by_status || {}).reduce(function(a, k){ return a + d.stats.badges_by_status[k]; }, 0);
    var printedAll = n("PRINTED") + n("DELIVERED") + n("EXPIRED"), approvedAll = n("APPROVED") + n("READY_TO_PRINT") + printedAll;
    var kpis = [
      ["الموظفون المسجلون", d.stats.employees, "طلبات جديدة بالفترة: " + per.requests, ""],
      ["الباجات الصادرة", issuedAll, "في الفترة: " + per.issued, "ok"],
      ["الباجات المطبوعة", printedAll, "نسخ بالفترة: " + per.printed, "ok"],
      ["الطلبات الجديدة (الفترة)", per.requests, "بانتظار التدقيق الآن: " + (n("NEW") + n("UNDER_REVIEW")), "warn"],
      ["قيد المراجعة", n("NEW") + n("UNDER_REVIEW") + n("PENDING_APPROVAL"), "بانتظار المدير: " + n("PENDING_APPROVAL"), "warn"],
      ["الموافق عليها", approvedAll, "موافقات بالفترة: " + per.approved, "ok"],
      ["المرفوضة", n("REJECTED"), "رفض بالفترة: " + per.rejected, "err"],
      ["باجات منتهية الصلاحية", ex.expired, "", "err"],
      ["تنتهي خلال 30 يوماً", ex.d30, "خلال 90 يوماً: " + ex.d90, "warn"],
      ["الحسابات الإدارية النشطة", d.data.active_accounts, "", ""]
    ];
    var kp = h("div", { class:"kpis" }, kpis.map(function(k){
      return h("div", { class:"stat kpi tone-" + k[3] }, h("span", { text:k[0] }), h("b", { text:String(k[1]) }), k[2] ? h("small", { text:k[2] }) : null);
    }));

    // trend (lines)
    var trend = card("حركة الإصدار", "التسجيل والإصدار والطباعة عبر الفترة"), ro1 = h("div", { class:"readout muted", text:"اضغط على نقطة لعرض قيمتها" });
    var hasSeries = series.some(function(s){ return s.requests || s.issued || s.printed; });
    if(hasSeries){
      var defs = [{ key:"requests", label:"طلبات جديدة", color:C.warn }, { key:"issued", label:"باجات صادرة", color:C.p }, { key:"printed", label:"نسخ مطبوعة", color:C.ok }];
      trend.append(lineChart(series, defs, bucket, ro1), h("div", { class:"legend" }, defs.map(function(x){ return h("span", null, h("i", { style:"background:" + x.color }), x.label); })), ro1);
    }else trend.append(empty());

    // donut by status (grouped)
    var sd = d.data.status_dist || {}, g = function(a){ return a.reduce(function(s, k){ return s + (sd[k] || 0); }, 0); };
    var groups = [
      { label:"جديد / قيد التدقيق", value:g(["NEW", "UNDER_REVIEW"]), color:C.warn }, { label:"معاد للتعديل", value:g(["RETURNED"]), color:C.mix(C.warn, C.err, 0.5) },
      { label:"بانتظار موافقة المدير", value:g(["PENDING_APPROVAL", "VERIFIED"]), color:C.s }, { label:"جاهز للطباعة", value:g(["APPROVED", "READY_TO_PRINT"]), color:C.p },
      { label:"مطبوع / مُسلَّم", value:g(["PRINTED", "DELIVERED", "EXPIRED"]), color:C.ok }, { label:"مرفوض / ملغى", value:g(["REJECTED", "REVOKED"]), color:C.err }
    ];
    var total = groups.reduce(function(a, x){ return a + x.value; }, 0), pie = card("الطلبات حسب الحالة", "للطلبات المقدّمة خلال الفترة");
    if(total) pie.append(donut(groups, total), h("div", { class:"legend", style:"margin-top:8px" }, groups.filter(function(x){ return x.value; }).map(function(x){ return h("span", null, h("i", { style:"background:" + x.color }), x.label + " (" + x.value + ")"); })));
    else pie.append(empty());

    // bars
    var bars = card(bucket === "month" ? "الباجات الصادرة شهرياً" : "الباجات الصادرة", "عدد الباجات التي أُصدرت في كل " + (bucket === "month" ? "شهر" : bucket === "week" ? "أسبوع" : "يوم")), ro2 = h("div", { class:"readout muted", text:"اضغط على عمود لعرض قيمته" });
    if(series.some(function(s){ return s.issued; })) bars.append(barChart(series, "issued", C.p, bucket, ro2, "باج"), ro2); else bars.append(empty());

    // departments
    var dep = card("التوزيع حسب مكان العمل", "الطلبات المقدّمة خلال الفترة"), deps = d.data.by_department || [];
    if(deps.length){ var mx = Math.max.apply(null, deps.map(function(x){ return x.n; }));
      deps.forEach(function(x){ dep.append(h("div", { class:"barrow" }, h("div", { class:"n", style:"width:120px", text:x.name }), h("div", { class:"t" }, h("i", { style:"width:" + (x.n / mx * 100) + "%" })), h("div", { class:"c", text:String(x.n) }))); }); }
    else dep.append(empty());

    // needs action
    var need = card("طلبات تحتاج إجراء", "اضغط على أي طلب لفتح تفاصيله"), needs = d.needs, any = false;
    [["pending", "بانتظار موافقة المدير", "warn"], ["review", "قيد التدقيق منذ أكثر من يومين", "warn"], ["returned", "معادة للموظف ولم تُعدَّل منذ أسبوع", "err"],
     ["ready", "جاهزة للطباعة منذ أكثر من يومين", "warn"], ["expiring", "باجات تنتهي خلال 30 يوماً", "err"]].forEach(function(cat){
      var grp = needs[cat[0]]; if(!grp || !grp.count) return; any = true;
      need.append(h("h3", { class:"need-h tone-" + cat[2], text:cat[1] + " (" + grp.count + ")" }));
      grp.rows.forEach(function(r){
        var line = h("div", { class:"act", role:"button", tabindex:"0" }, h("div", { class:"ico", text:"›" }),
          h("div", { style:"flex:1;min-width:0" }, h("div", { text:r.name || "—" }), h("div", { class:"muted", text:(cat[0] === "expiring" ? "باج " : "طلب ") + r.request_no + (cat[0] === "expiring" ? " · ينتهي " + String(r.at).slice(0, 10) : " · منذ " + daysSince(r.at) + " يوم") })));
        if(r.id) line.onclick = function(){ env.openRequest(r.id); };
        need.append(line);
      });
    });
    if(!any) need.append(h("div", { class:"empty" }, "✔ لا توجد طلبات تحتاج تدخلاً الآن"));

    // activity
    var act = card("آخر النشاطات", "آخر العمليات داخل المنظومة"), acts = d.activity || [];
    if(!acts.length) act.append(empty("لا توجد نشاطات بعد"));
    acts.forEach(function(a){
      var ds = describe(a), who = a.actor_name || (a.action === "INSERT" || a.entity === "employees" ? "الموظف" : "النظام");
      var row = h("div", { class:"act" + (a.request_id ? " click" : "") }, h("div", { class:"ico", text:ds.ico }),
        h("div", { style:"flex:1;min-width:0" }, h("div", null, h("b", { text:ds.text }), a.employee_name ? " — " + a.employee_name : "", a.request_no ? h("span", { class:"muted ltr", style:"margin-right:6px", text:a.request_no }) : null),
          h("div", { class:"muted", text:who + " · " + fmtTime(a.at) })));
      if(a.request_id) row.onclick = function(){ env.openRequest(a.request_id); };
      act.append(row);
    });

    body.replaceChildren(kp, h("div", { class:"bento", style:"margin-top:12px" },
      h("div", { class:"s8" }, trend), h("div", { class:"s4" }, pie), h("div", { class:"s6" }, bars), h("div", { class:"s6" }, dep), h("div", { class:"s6" }, need), h("div", { class:"s6" }, act)));
    upd.textContent = "آخر تحديث: " + fmtTime(d.generated_at);
  }

  function load(){
    if(busy) return;
    var rg = rangeFor(key, custom);
    if(!rg){ toast("اختر تاريخ البداية والنهاية (والنهاية بعد البداية)", true); return; }
    busy = true; body.replaceChildren(skeleton());
    api("dashboard.data", rg).then(draw).catch(function(e){
      var retry = h("button", { class:"btn", type:"button", text:"إعادة المحاولة" }); retry.onclick = load;
      body.replaceChildren(h("div", { class:"card" }, h("p", { text:"تعذر تحميل لوحة المعلومات: " + e.message }), retry));
    }).then(function(){ busy = false; });
  }
  load();
}

window.DashUI = { render: render, rangeFor: rangeFor };
})();
