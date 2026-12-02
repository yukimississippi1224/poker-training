// Play screen: full hands against computer opponents, with feedback on each decision.
import { STREET, legal, potTotal } from "./holdem.js";
import { describe, CAT, catOf } from "./cards.js";
import { raiseSizes } from "./reads.js";
import { LEVELS } from "./bot.js";
import { esc, cardHTML } from "./dom.js";
import { SEAT, BET, DEALER, chips } from "./table.js";

const VERDICT = { good: ["◎", "最適"], ok: ["○", "許容"], rare: ["△", "頻度が低い"], bad: ["×", "ミス"] };
const fmt = (x) => String(Math.round(x * 10) / 10);
const at = ([x, y]) => "left:" + x + "%;top:" + y + "%";
const signed = (x) => (x > 0 ? "+" : x < 0 ? "−" : "±") + fmt(Math.abs(x));

const TAG = { fold: "FOLD", check: "CHECK", call: "CALL", bet: "BET", raise: "RAISE", allin: "ALL-IN" };
const WORD = { fold: "フォールド", check: "チェック", call: "コール", bet: "ベット", raise: "レイズ", allin: "オールイン" };
const tagClass = (t) => (t === "bet" || t === "raise" || t === "allin" ? "t-raise" : t === "call" || t === "check" ? "t-call" : "");

function lastActs(h) {
  const m = {};
  h.log.forEach((e) => { if (e.street === h.street || e.type === "fold") m[e.seat] = e; });
  return m;
}

function tableHTML(P) {
  const h = P.hand, hero = P.heroSeat, n = h.players.length;
  const acts = lastActs(h);
  const show = (p) => h.done && (P.reveal || (!p.folded && h.result.showdown));
  let s = '<div class="ptable play" role="img" aria-label="テーブル">';
  s += '<div class="rail"><div class="cloth"><span class="cloth-mark">6-MAX · 100BB</span></div></div>';
  s += '<div class="pot" style="' + at([50, h.board.length ? 29 : 37]) + '">' + (h.pot > 0 ? chips(h.pot) : "") + "<span>ポット <b>" + fmt(potTotal(h)) + "</b>bb</span></div>";
  s += '<div class="board" style="' + at([50, 42]) + '">';
  for (let i = 0; i < 5; i++) s += h.board[i] ? '<div class="bcard">' + cardHTML(h.board[i]) + "</div>" : '<div class="bslot"></div>';
  s += "</div>";
  h.players.forEach((p) => {
    const slot = (p.seat - hero + n) % n;
    const e = acts[p.seat];
    if (slot !== 0) {
      const st = p.folded ? "fold" : "in";
      s += '<div class="seat2 ' + st + (h.toAct === p.seat ? " turn" : "") + '" style="' + at(SEAT[slot]) + '">';
      if (show(p)) s += '<div class="faceup">' + p.cards.map(cardHTML).join("") + "</div>";
      else if (!p.folded) s += '<div class="backs"><i></i><i></i></div>';
      if (e && !(p.folded && e.type !== "fold")) s += '<span class="atag ' + tagClass(e.type) + '">' + TAG[e.type] + "</span>";
      s += '<div class="plate"><b>' + p.pos + "</b><span>" + (p.allin ? "ALL-IN" : fmt(p.stack)) + "</span></div></div>";
    }
    if (p.bet > 0) s += '<div class="bet" style="' + at(BET[slot]) + '">' + chips(p.bet) + "<span>" + fmt(p.bet) + "</span></div>";
    if (p.pos === "BTN") s += '<div class="dealer" style="' + at(DEALER[slot]) + '">D</div>';
  });
  const me = h.players[hero];
  s += '<div class="hero-cards' + (me.folded ? " folded" : "") + '">' + me.cards.map(cardHTML).join("") + "</div>";
  const note = h.board.length && !me.folded ? describe(me.cards, h.board) : "";
  s += '<div class="hero-plate' + (h.toAct === hero ? " turn" : "") + '"><b>' + me.pos + "</b><span>" + (me.allin ? "ALL-IN" : fmt(me.stack) + "bb") + "</span>" + (note ? "<em>" + esc(note) + "</em>" : "") + "</div>";
  return s + "</div>";
}

function logHTML(h, hero) {
  const rows = [];
  for (let st = 0; st <= h.street; st++) {
    const es = h.log.filter((e) => e.street === st);
    if (!es.length) continue;
    rows.push("<li><span class=\"st\">" + STREET[st] + "</span> " + es.map((e) => {
      const who = e.seat === hero ? "<b>あなた</b>" : h.players[e.seat].pos;
      return who + " " + WORD[e.type] + (e.type === "bet" || e.type === "raise" || e.type === "allin" ? " " + fmt(e.to) : e.type === "call" ? " " + fmt(e.add) : "");
    }).join("、") + "</li>");
  }
  return rows.length ? '<ol class="actlog playlog">' + rows.join("") + "</ol>" : "";
}

function buttons(P) {
  const h = P.hand, L = legal(h);
  const b = (cls, v, nm, sub) => '<button class="act ' + cls + '" data-cmd="pact" data-v="' + v + '"><span class="nm">' + nm + '</span><span class="sub">' + (sub || "&nbsp;") + "</span></button>";
  let s = '<div class="acts n2">';
  if (!L.canCheck) s += b("a-f", "fold", "フォールド");
  const limp = h.street === 0 && h.currentBet === 1 && h.players[h.toAct].pos !== "BB";
  s += L.canCheck ? b("a-c", "check", "チェック") : b("a-c", "call", limp ? "リンプ" : "コール", fmt(L.toCall) + "bb");
  if (L.canCheck) s += '<span class="act-gap"></span>';
  s += "</div>";
  if (L.canRaise) {
    const sizes = raiseSizes(h);
    s += '<div class="acts n' + (sizes.length + 1) + '">';
    sizes.forEach((o) => { s += b("a-r", "raise:" + o.to, esc(o.label), fmt(o.to) + "bb"); });
    s += b("a-a", "allin", "オールイン", fmt(L.maxTo) + "bb");
    s += "</div>";
  }
  return s;
}

/** Where the estimated equity came from (postflop decisions only). */
function basisHTML(d) {
  if (!d.basis || !d.basis.length) return "";
  return '<details class="basis"><summary>推定勝率の根拠</summary>' + d.basis.map((l) => (l.startsWith("<b>") && l.endsWith("</b>") ? "<h4>" + l.slice(3, -4) + "</h4>" : "<p>" + l + "</p>")).join("") + "</details>";
}

function fbCard(d, open) {
  const V = VERDICT[d.v];
  let s = '<div class="fb pfb" id="fb"><div class="verdict v-' + d.v + '"><span class="mark">' + V[0] + '</span><span class="word">' + V[1] + "</span>";
  s += '<span class="deckmsg">' + esc(STREET[d.street]) + "</span></div>";
  s += '<p class="note">あなた: <b>' + esc(d.chosen) + "</b>" + (d.v === "good" ? "" : " → 基本は <b>" + esc(d.bestName) + "</b>") + "</p>";
  s += open ? '<ul class="notes">' + d.lines.map((l) => "<li>" + l + "</li>").join("") + "</ul>" + basisHTML(d) : "";
  if (d.deckMsg) s += '<p class="fine">' + esc(d.deckMsg) + "</p>";
  return s + "</div>";
}

function decisionsHTML(P) {
  if (!P.decisions.length) return '<p class="fine">このハンドではあなたの判断はありませんでした。</p>';
  return P.decisions.map((d, i) => {
    const V = VERDICT[d.v];
    return '<details class="dec"' + (P.fb === "end" && d.v !== "good" ? " open" : "") + '><summary><span class="v-' + d.v + ' mk">' + V[0] + "</span>" + esc(STREET[d.street]) + "：" + esc(d.chosen) +
      (d.v === "good" ? "" : ' <span class="dim">→ ' + esc(d.bestName) + "</span>") + "</summary>" +
      '<ul class="notes">' + d.lines.map((l) => "<li>" + l + "</li>").join("") + "</ul>" + basisHTML(d) + "</details>";
  }).join("");
}

function resultHTML(P) {
  const h = P.hand, hero = P.heroSeat, r = h.result, net = r.net[hero];
  let s = '<div class="fb result"><div class="verdict ' + (net > 0 ? "v-good" : net < 0 ? "v-bad" : "v-ok") + '"><span class="mark">' + signed(net) + '</span><span class="word">bb</span>';
  s += '<span class="deckmsg">' + (r.showdown ? "ショーダウン" : "相手が降りて決着") + "</span></div>";
  const winners = h.players.filter((p) => r.pay[p.seat] > 0);
  s += '<p class="note">' + winners.map((p) => (p.seat === hero ? "あなた" : p.pos) + " が " + fmt(r.pay[p.seat]) + "bb 獲得" + (r.showdown ? "（" + CAT[catOf(r.scores[p.seat])] + "）" : "")).join("、") + "</p>";
  if (r.showdown) {
    s += '<div class="sd">' + h.players.filter((p) => !p.folded).map((p) =>
      '<div class="sd-row"><span class="who">' + (p.seat === hero ? "あなた" : p.pos) + '</span><span class="mini">' + p.cards.map(cardHTML).join("") + "</span><span>" + esc(describe(p.cards, h.board)) + "</span></div>").join("") + "</div>";
  }
  s += '<div class="sec tight"><h2>あなたの判断</h2>' + decisionsHTML(P) + "</div>";
  s += '<div class="btns"><button class="next" data-cmd="next-hand">次のハンド →</button></div>';
  s += '<button class="link reveal" data-cmd="reveal">' + (P.reveal ? "手札を隠す" : "全員の手札を見る") + "</button>";
  return s + "</div>";
}

function controlsHTML(P, stats) {
  let s = '<div class="seg lvseg" role="group" aria-label="相手の強さ">';
  LEVELS.forEach((l) => { s += '<button data-cmd="plevel" data-v="' + l.id + '" aria-pressed="' + (P.level === l.id) + '"><small>Lv' + l.id + "</small>" + l.name + "</button>"; });
  s += "</div>";
  s += '<p class="fine lvdesc">相手: ' + esc(LEVELS[P.level - 1].desc) + "</p>";
  s += '<div class="chips small"><span class="chip-label">解説</span>' +
    '<button class="chip" data-cmd="pfb" data-v="now" aria-pressed="' + (P.fb === "now") + '">毎回すぐ</button>' +
    '<button class="chip" data-cmd="pfb" data-v="end" aria-pressed="' + (P.fb === "end") + '">ハンド後にまとめて</button></div>';
  const S = P.sess;
  s += '<div class="session"><div class="stat"><b>' + S.hands + '</b><span>ハンド</span></div><div class="stat"><b>' + signed(S.net) + '</b><span>収支 bb</span></div>' +
    '<div class="stat"><b>' + (S.hands ? signed((S.net / S.hands) * 100) : "–") + '</b><span>bb/100</span></div><div class="stat"><b>' + (S.n ? Math.round((S.sum / S.n) * 100) + "%" : "–") + "</b><span>判断スコア</span></div></div>";
  if (stats && stats.hands) s += '<p class="fine">通算 ' + stats.hands + " ハンド · 収支 " + signed(stats.net) + "bb · 判断スコア " + (stats.n ? Math.round((stats.sum / stats.n) * 100) + "%" : "–") + '　<button class="link inline" data-cmd="psess-reset">今回の集計をリセット</button></p>';
  return s;
}

export function playView(state) {
  const P = state.play;
  let s = controlsHTML(P, state.playStats);
  if (!P.hand) {
    s += '<div class="felt empty"><p>6人テーブルで最初から最後までプレイします。あなたの判断ごとに、レンジ表と勝率・ポットオッズから採点と解説が出ます。</p>' +
      '<p class="fine">毎ハンド全員 100bb から。ボタンは1ハンドごとに回ります。プリフロップのミスは復習デッキにも入ります。</p>' +
      '<button class="next" data-cmd="next-hand">ハンドを配る →</button></div>';
    return s;
  }
  const h = P.hand;
  s += '<div class="spot-head playhead"><span class="kind">HAND ' + P.handNo + "</span><span>" + STREET[h.street] + (h.done ? " · 終了" : "") + "</span>" +
    (h.toAct === P.heroSeat ? '<span class="tag yourturn">あなたの番</span>' : !h.done ? '<span class="thinking">考え中…</span>' : "") + "</div>";
  s += tableHTML(P);
  s += logHTML(h, P.heroSeat);
  if (!h.done && h.toAct === P.heroSeat) s += buttons(P);
  if (P.fb === "now" && P.last && !h.done) s += fbCard(P.last, true);
  if (h.done) s += resultHTML(P);
  return s;
}
