const API = "https://ledger-api-amber.vercel.app";
const $ = (sel, root = document) => root.querySelector(sel);
const main = () => $("#main");
const store = { token: localStorage.getItem("lg_token") || null, user: null, route: "", seq: 0, flash: null };

function h(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) n.setAttribute(k, "");
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return n;
}
const clear = (node) => { while (node.firstChild) node.removeChild(node.firstChild); };

async function api(path, { method = "GET", body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (auth && store.token) headers.authorization = "Bearer " + store.token;
  const res = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((data && data.error && data.error.message) || res.statusText || "Request failed");
    err.status = res.status;
    err.code = data && data.error && data.error.code;
    throw err;
  }
  return data;
}

const cents = (v) => Number(v || 0);
const money = (v) => {
  const n = cents(v) / 100;
  return (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
const when = (iso) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");

function chrome() {
  $("#who").textContent = store.user ? store.user.email : "not signed in";
  $("#signout").hidden = !store.user;
  $("#signout").onclick = (ev) => {
    ev.preventDefault();
    store.token = null; store.user = null; localStorage.removeItem("lg_token");
    chrome(); location.hash = "#/overview"; render();
  };
  for (const a of document.querySelectorAll("#nav a")) {
    a.setAttribute("aria-current", store.route.includes(a.dataset.nav) ? "true" : "false");
  }
}

function pageHead(title, sub, right) {
  return h("div", { class: "page-h" }, h("div", {}, h("h1", {}, title), h("div", { class: "sub" }, sub)), right || null);
}

/* ---------------- auth ---------------- */
function renderAuth(mode = "signin") {
  const root = main(); clear(root);
  const err = h("div", { class: "err" });
  const email = h("label", { class: "field" }, h("span", {}, "Email"), h("input", { id: "email", type: "email", autocomplete: "email" }));
  const pass = h("label", { class: "field" }, h("span", {}, "Password"), h("input", { id: "password", type: "password", autocomplete: mode === "signup" ? "new-password" : "current-password" }));
  const name = h("label", { class: "field" }, h("span", {}, "Name"), h("input", { id: "name", autocomplete: "name" }));
  const submit = h("button", { class: "btn", style: "width:100%;margin-top:6px", type: "submit" }, mode === "signup" ? "Create account" : "Sign in");
  const form = h("form", { class: "auth" },
    h("div", { class: "mark mark-lg", style: "margin-bottom:14px" }, "Ledger", h("span", {}, ".")),
    h("h2", {}, mode === "signup" ? "Create an operator account" : "Sign in to the ledger"),
    h("p", { class: "hint" }, mode === "signup" ? "Passwords are hashed with bcrypt; sessions last seven days." : "The books are shared by every operator account."),
    email, ...(mode === "signup" ? [name] : []), pass, submit, err,
    h("p", { class: "hint", style: "margin-top:12px" },
      mode === "signup"
        ? h("a", { href: "#/overview", onclick: () => setTimeout(() => renderAuth("signin"), 0), style: "text-decoration:underline" }, "I already have an account")
        : h("a", { href: "#/overview", onclick: () => setTimeout(() => renderAuth("signup"), 0), style: "text-decoration:underline" }, "Create one")),
  );
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    submit.disabled = true; err.textContent = "";
    try {
      const payload = { email: $("#email").value, password: $("#password").value };
      if (mode === "signup") payload.name = $("#name").value;
      const res = await api("/v1/auth/" + (mode === "signup" ? "register" : "login"), { method: "POST", body: payload, auth: false });
      store.token = res.token; store.user = res.user; localStorage.setItem("lg_token", res.token);
      chrome(); location.hash = "#/overview"; render();
    } catch (e) {
      err.textContent = e.message; submit.disabled = false;
    }
  };
  root.append(form);
}

/* ---------------- overview ---------------- */
async function renderOverview() {
  const root = main(); clear(root);
  const [accounts, integrity, txns] = await Promise.all([
    api("/v1/accounts"), api("/v1/ledger/integrity"), api("/v1/transactions?limit=10"),
  ]);
  const cash = accounts.data.find((a) => a.code === "cash");
  const revenue = accounts.data.find((a) => a.code === "revenue");

  root.append(pageHead("Overview", "Every figure below is read from the ledger API on load.",
    h("span", { class: "tag " + (integrity.balanced ? "ok" : "bad") }, integrity.balanced ? "books balanced" : "books broken")));

  const kpis = h("div", { class: "kpis" },
    h("div", { class: "kpi" }, h("div", { class: "k" }, "Cash at processor"), h("div", { class: "v" }, money(cash ? cash.balanceCents : 0)), h("div", { class: "n" }, "asset")),
    h("div", { class: "kpi" }, h("div", { class: "k" }, "Sales revenue"), h("div", { class: "v" }, money(Math.abs(cents(revenue ? revenue.balanceCents : 0)))), h("div", { class: "n" }, "credit balance")),
    h("div", { class: "kpi" }, h("div", { class: "k" }, "Entries"), h("div", { class: "v" }, integrity.entryCount), h("div", { class: "n" }, integrity.transactionCount + " transactions")),
    h("div", { class: "kpi" }, h("div", { class: "k" }, "Sum of entries"), h("div", { class: "v" + (cents(integrity.sumCents) === 0 ? "" : " neg") }, money(integrity.sumCents)), h("div", { class: "n" }, "must always be 0.00")),
  );
  root.append(kpis);

  const acc = h("section", { class: "panel" });
  acc.append(h("div", { class: "panel-h" }, h("span", { class: "panel-t" }, "Accounts"), h("span", { class: "tag" }, accounts.data.length + " accounts")));
  const at = h("table");
  at.append(h("thead", {}, h("tr", {}, h("th", {}, "Account"), h("th", {}, "Code"), h("th", {}, "Type"), h("th", { class: "n" }, "Balance"))));
  const ab = h("tbody");
  for (const a of accounts.data) {
    ab.append(h("tr", {},
      h("td", {}, a.name),
      h("td", { class: "mono" }, a.code),
      h("td", {}, h("span", { class: "tag" }, a.type)),
      h("td", { class: "n" + (cents(a.balanceCents) < 0 ? " neg" : "") }, money(a.balanceCents)),
    ));
  }
  at.append(ab); acc.append(at); root.append(acc);

  const tx = h("section", { class: "panel" });
  tx.append(h("div", { class: "panel-h" }, h("span", { class: "panel-t" }, "Recent transactions"),
    h("span", { class: "tag" }, "newest first")));
  const tt = h("table");
  tt.append(h("thead", {}, h("tr", {}, h("th", {}, "Transaction"), h("th", {}, "Description"), h("th", {}, "Posted"), h("th", { class: "n" }, "Sum"))));
  const tb = h("tbody");
  for (const t of txns.data) {
    tb.append(h("tr", {},
      h("td", { class: "mono" }, t.id.slice(0, 8)),
      h("td", {}, t.description),
      h("td", { class: "mono" }, when(t.createdAt)),
      h("td", { class: "n" }, money(t.sumCents)),
    ));
    const entries = h("tr", { class: "entries" });
    const cell = h("td", { colspan: "4" });
    cell.append(h("div", { class: "mono" }, t.entries.map((e) => `${e.accountCode} ${cents(e.amountCents) < 0 ? "−" : "+"}${money(Math.abs(cents(e.amountCents)))}`).join("   ")));
    entries.append(cell);
    tb.append(entries);
  }
  tt.append(tb); tx.append(tt); root.append(tx);
}

/* ---------------- charges ---------------- */
async function renderCharges() {
  const root = main(); clear(root);
  root.append(pageHead("Charges", "A charge is one balanced transaction: cash up, revenue down."));

  const form = h("form", { class: "panel" });
  form.append(h("div", { class: "panel-h" }, h("span", { class: "panel-t" }, "Take a charge"), h("span", { class: "tag" }, "POST /v1/charges")));
  const fb = h("div", { class: "panel-b" });
  const row = h("div", { class: "form-row" },
    h("label", { class: "field" }, h("span", {}, "Amount (USD)"), h("input", { id: "amount", value: "49.00", inputmode: "decimal" })),
    h("label", { class: "field" }, h("span", {}, "Reference"), h("input", { id: "reference", value: "INV-" + Math.floor(Math.random() * 9000 + 1000) })),
    h("button", { class: "btn", type: "submit" }, "Charge"),
  );
  const msg = h("div", { class: "ok" });
  const err = h("div", { class: "err" });
  fb.append(row, msg, err); form.append(fb);
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    msg.textContent = ""; err.textContent = "";
    const amountCents = Math.round(Number($("#amount").value) * 100);
    try {
      const res = await api("/v1/charges", { method: "POST", body: { amountCents, reference: $("#reference").value } });
      msg.textContent = `${res.replayed ? "reference already charged — returned the original" : "charged"} · ${res.charge.reference} · ${money(res.charge.amountCents)}`;
      $("#reference").value = "INV-" + Math.floor(Math.random() * 9000 + 1000);
      await refreshChargeTable();
    } catch (e) { err.textContent = e.message; }
  };
  root.append(form);

  const panel = h("section", { class: "panel" });
  panel.append(h("div", { class: "panel-h" }, h("span", { class: "panel-t" }, "Recent charges"), h("span", { class: "tag", id: "chargeCount" }, "—")));
  panel.append(h("div", { id: "chargeTable" }));
  panel.append(h("div", { class: "hint-line" }, "Refund reverses part or all of a charge as its own balanced transaction. Leaving the box empty refunds the remainder."));
  root.append(panel);
  await refreshChargeTable();
}

async function refreshChargeTable() {
  const wrap = $("#chargeTable");
  if (!wrap) return;
  clear(wrap);
  const { data } = await api("/v1/charges?limit=25");
  const count = $("#chargeCount");
  if (count) count.textContent = data.length + " charges";
  if (!data.length) { wrap.append(h("div", { class: "panel-b empty" }, "No charges yet.")); return; }
  const t = h("table");
  t.append(h("thead", {}, h("tr", {},
    h("th", {}, "Reference"), h("th", { class: "n" }, "Amount"), h("th", { class: "n" }, "Refunded"),
    h("th", {}, "Status"), h("th", {}, "Created"), h("th", { class: "n" }, "Refund"))));
  const tb = h("tbody");
  for (const c of data) {
    const input = h("input", { placeholder: "full", inputmode: "decimal" });
    const btn = h("button", { class: "btn sm ghost", type: "button" }, "Refund");
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        const raw = input.value.trim();
        const amountCents = raw ? Math.round(Number(raw) * 100) : undefined;
        await api(`/v1/charges/${c.id}/refund`, { method: "POST", body: amountCents ? { amountCents } : {} });
        await refreshChargeTable();
      } catch (e) { alert(e.message); btn.disabled = false; }
    };
    const statusClass = c.status === "refunded" ? "bad" : c.status === "partially_refunded" ? "warn" : "ok";
    tb.append(h("tr", {},
      h("td", { class: "mono" }, c.reference),
      h("td", { class: "n" }, money(c.amountCents)),
      h("td", { class: "n" + (cents(c.refundedCents) ? " neg" : "") }, cents(c.refundedCents) ? "-" + money(c.refundedCents) : money(0)),
      h("td", {}, h("span", { class: "tag " + statusClass }, c.status.replace("_", " "))),
      h("td", { class: "mono" }, when(c.createdAt)),
      h("td", {}, h("div", { class: "row-actions" }, input, btn)),
    ));
  }
  t.append(tb); wrap.append(t);
}

/* ---------------- webhooks ---------------- */
async function renderWebhooks() {
  const root = main(); clear(root);
  root.append(pageHead("Webhooks", "Every charge and refund emits a signed event; the dispatcher retries with backoff and dead-letters what it cannot deliver."));

  const form = h("form", { class: "panel" });
  form.append(h("div", { class: "panel-h" }, h("span", { class: "panel-t" }, "Register an endpoint"), h("span", { class: "tag" }, "HMAC-SHA256")));
  const fb = h("div", { class: "panel-b" });
  const msg = h("div", { class: "ok" }); const err = h("div", { class: "err" });
  fb.append(h("div", { class: "form-row" },
    h("label", { class: "field", style: "grid-column:1/-1" }, h("span", {}, "Endpoint URL"),
      h("input", { id: "url", value: API + "/v1/demo/receiver" })),
    h("button", { class: "btn", type: "submit" }, "Register"),
  ), msg, err);
  form.append(fb);
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    msg.textContent = ""; err.textContent = "";
    try {
      const res = await api("/v1/webhooks/endpoints", { method: "POST", body: { url: $("#url").value } });
      msg.textContent = "registered · signing secret " + (res.data.secret || "").slice(0, 10) + "…";
      await renderWebhooks();
    } catch (e) { err.textContent = e.message; }
  };
  root.append(form);

  const [endpoints, deliveries] = await Promise.all([api("/v1/webhooks/endpoints"), api("/v1/webhooks/deliveries")]);

  const ep = h("section", { class: "panel" });
  ep.append(h("div", { class: "panel-h" }, h("span", { class: "panel-t" }, "Endpoints"), h("span", { class: "tag" }, endpoints.data.length + " registered")));
  const et = h("table");
  et.append(h("thead", {}, h("tr", {}, h("th", {}, "URL"), h("th", {}, "Secret"), h("th", {}, "Active"), h("th", {}, "Created"))));
  const eb = h("tbody");
  for (const e of endpoints.data) {
    eb.append(h("tr", {},
      h("td", { class: "mono" }, e.url),
      h("td", { class: "mono" }, String(e.secret || "").slice(0, 10) + "…"),
      h("td", {}, h("span", { class: "tag " + (e.active ? "ok" : "bad") }, e.active ? "active" : "off")),
      h("td", { class: "mono" }, when(e.createdAt)),
    ));
  }
  if (!endpoints.data.length) eb.append(h("tr", {}, h("td", { colspan: "4", class: "empty" }, "No endpoints yet.")));
  et.append(eb); ep.append(et); root.append(ep);

  const dl = h("section", { class: "panel" });
  const dispatchBtn = h("button", { class: "btn sm", type: "button" }, "Send pending now");
  const dmsg = h("div", { class: "ok", style: "padding:0 14px" });
  dispatchBtn.onclick = async () => {
    dispatchBtn.disabled = true;
    try {
      const res = await api("/v1/webhooks/dispatch", { method: "POST", body: { limit: 10 } });
      dmsg.textContent = `attempted ${res.results ? res.results.length : 0} · delivered ${res.results ? res.results.filter((r) => r.delivered).length : 0}`;
      setTimeout(() => renderWebhooks(), 400);
    } catch (e) { dmsg.textContent = e.message; dispatchBtn.disabled = false; }
  };
  dl.append(h("div", { class: "panel-h" }, h("span", { class: "panel-t" }, "Delivery log"), dispatchBtn));
  dl.append(dmsg);
  const dt = h("table");
  dt.append(h("thead", {}, h("tr", {}, h("th", {}, "Delivery"), h("th", {}, "Event"), h("th", {}, "Status"),
    h("th", { class: "n" }, "Attempts"), h("th", { class: "n" }, "Last code"), h("th", {}, "Next attempt"))));
  const db = h("tbody");
  for (const d of deliveries.data.slice(0, 20)) {
    const cls = d.status === "delivered" ? "ok" : d.status === "dead" ? "bad" : "warn";
    db.append(h("tr", {},
      h("td", { class: "mono" }, String(d.id).slice(0, 8)),
      h("td", { class: "mono" }, String(d.eventId || "").slice(0, 8)),
      h("td", {}, h("span", { class: "tag " + cls }, d.status)),
      h("td", { class: "n" }, d.attempts),
      h("td", { class: "n" }, d.lastStatusCode == null ? "—" : d.lastStatusCode),
      h("td", { class: "mono" }, when(d.nextAttemptAt)),
    ));
  }
  if (!deliveries.data.length) db.append(h("tr", {}, h("td", { colspan: "6", class: "empty" }, "No deliveries yet. Take a charge to emit one.")));
  dt.append(db); dl.append(dt); root.append(dl);
}

/* ---------------- router ---------------- */
async function render() {
  const seq = (store.seq += 1);
  const route = location.hash || "#/overview";
  store.route = route;
  document.documentElement.classList.toggle("signin", !store.user);
  chrome();
  if (!store.user) { renderAuth(); return; }
  try {
    if (route.includes("/charges")) await renderCharges();
    else if (route.includes("/webhooks")) await renderWebhooks();
    else await renderOverview();
    if (seq !== store.seq) return;
  } catch (err) {
    if (err.status === 401) {
      store.token = null; store.user = null; localStorage.removeItem("lg_token");
      renderAuth(); return;
    }
    clear(main());
    main().append(h("div", { class: "empty", style: "padding:40px" }, "Something went wrong: " + err.message));
  }
}

async function boot() {
  window.addEventListener("hashchange", render);
  if (store.token) {
    try { store.user = (await api("/v1/auth/me")).user; }
    catch (e) { store.token = null; localStorage.removeItem("lg_token"); }
  }
  if (!location.hash) location.hash = "#/overview";
  await render();
}
boot();
