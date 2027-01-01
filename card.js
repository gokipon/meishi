// meishi: QR から開く名刺（2026-12-20）
// リンクは https://…/meishi/#<名刺の id>.<鍵>。# より後ろはブラウザの外へ送られないので、鍵は置き場（GitHub）に届かない
// 置き場には、鍵のかかった塊だけがある: c/<id>/card.bin（紹介と写真の一覧）、c/<id>/<n>.bin（写真）
// 塊の形は iOS の CryptoKit の AES.GCM.SealedBox.combined と同じ: 先頭 12 バイトが nonce、残りが暗号文＋16 バイトの tag
(() => {
  const app = document.getElementById("app");
  const say = (t) => { app.innerHTML = ""; const p = document.createElement("p"); p.className = "wait"; p.textContent = t; app.appendChild(p); };
  const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; };
  const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

  // ポートフォリオへのリンクには「名刺から来た」と、この人だけの種（名刺の id から作る。id そのものは渡さない）を付ける。同じ人は毎回同じ場になる
  const forMe = (url, id) => { try { const u = new URL(url); if (u.host !== "gokipon.github.io" || u.pathname !== "/") return url;
    let h = 2166136261; for (const ch of id) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    if (!u.searchParams.has("from")) u.searchParams.set("from", "card"); if (!u.searchParams.has("s")) u.searchParams.set("s", h.toString(36).slice(0, 6)); return u.toString(); } catch { return url; } };
  const m = location.hash.slice(1).match(/^([0-9a-f]{16,64})\.([A-Za-z0-9_-]{43})$/);
  if (!m) { say("この名刺は、受け取った QR かリンクから開いてください。なくしたときは、渡した本人に言えば同じものをもう一度送れます"); return; }
  const [, id, k] = m;
  let keyP;
  try { keyP = crypto.subtle.importKey("raw", b64u(k), "AES-GCM", false, ["decrypt"]); } catch { say("この名刺は開けませんでした"); return; }

  const open = async (name) => {
    const r = await fetch(`c/${id}/${name}`, { cache: "no-store" });
    if (!r.ok) throw Object.assign(new Error("まだない"), { status: r.status });
    const b = new Uint8Array(await r.arrayBuffer());
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, await keyP, b.slice(12)));
  };
  const img = async (name) => URL.createObjectURL(new Blob([await open(name)], { type: "image/jpeg" }));
  const day = (iso) => { const d = new Date(iso); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; };

  // リンクをなくすと入れなくなるので、自分あてに残してもらう。共有の画面が出ないブラウザではコピーにする
  async function keep(btn) {
    const url = location.href;
    if (navigator.share) {
      try { await navigator.share({ title: "名刺", url }); return; }
      catch (e) { if (e.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); btn.textContent = "コピーしました。メモに残せます"; }
    catch { btn.textContent = "このページをブックマークしてください"; }
  }

  async function show() {
    let card;
    try { card = JSON.parse(new TextDecoder().decode(await open("card.bin"))); }
    catch (e) {
      // 置いてから GitHub に出るまで 1 分ほどかかる。404 のあいだは待って開き直す
      if (e.status === 404) { say("いま届けています。少しだけ待ってください"); setTimeout(show, 8000); return; }
      say("この名刺は開けませんでした"); return;
    }
    const p = card.profile || {}, photos = (card.photos || []).slice().sort((a, b) => (a.at < b.at ? 1 : -1));
    app.innerHTML = "";
    if (photos[0]) {
      const f = el("div", "now", null, app); const im = el("img", null, null, f); im.alt = "";
      el("div", "cap", photos.length > 1 ? `${day(photos[0].at)}　${photos.length} 回目に会った日` : `${day(photos[0].at)}　はじめて会った日`, f);
      img(photos[0].f).then((u) => (im.src = u)).catch(() => {});
    }
    el("h1", null, p.name || "", app);
    if (p.kana) el("div", "kana", p.kana, app);
    if (p.one) el("p", "one", p.one, app);
    for (const [key, title] of [["career", "経歴"], ["likes", "好きなこと"]]) {
      const xs = (p[key] || []).filter(Boolean); if (!xs.length) continue;
      const s = el("section", null, null, app); el("h2", null, title, s); const ul = el("ul", null, null, s);
      for (const x of xs) el("li", null, x, ul);
    }
    const links = (p.links || []).filter((l) => /^https:\/\//.test(l.url || ""));
    if (links.length) {
      const s = el("section", "links", null, app); el("h2", null, "つながる", s); const ul = el("ul", null, null, s);
      for (const l of links) { const li = el("li", null, null, ul); const a = el("a", null, l.label || l.url, li); a.href = forMe(l.url, m[1]); a.rel = "noopener noreferrer"; a.target = "_blank"; }
    }
    if (photos.length > 1) {
      const s = el("section", null, null, app); el("h2", null, "これまで", s); const g = el("div", "past", null, s);
      for (const ph of photos.slice(1)) { const fg = el("figure", null, null, g); const im = el("img", null, null, fg); im.alt = ""; el("figcaption", null, day(ph.at), fg); img(ph.f).then((u) => (im.src = u)).catch(() => {}); }
    }
    const kp = el("section", "keep", null, app);
    const kb = el("button", null, "リンクを自分に残す", kp); kb.type = "button"; kb.onclick = () => keep(kb);
    el("p", null, "なくすと、このページには戻れません", kp);
    el("footer", null, "この名刺は、あなたに渡したリンクでだけ開きます。中身は鍵をかけて置いてあり、置き場からは読めません", app);
  }
  show();
})();
