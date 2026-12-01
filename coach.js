// Feedback on the hero's decisions during play. Pure: call it BEFORE applying the action.
// Preflop uses the range data when a spot matches; postflop compares simulated equity
// (against the opponents' estimated ranges) with pot odds. Both are guides, not solver output.
import { grade } from "./scoring.js";
import { equity, describe } from "./cards.js";
import { STREET } from "./holdem.js";
import { preStrategy, rangeWeight, decisionFacts } from "./reads.js";

const pc = (x) => Math.round(x * 100) + "%";
const bb = (x) => Math.round(x * 10) / 10 + "bb";
const band = (f) => (f >= 0.5 ? "主力" : f >= 0.15 ? "混ぜる" : f >= 0.03 ? "まれ" : "なし");

/** Words for an action the hero took. */
export function actionLabel(h, a) {
  if (a.type === "fold") return "フォールド";
  if (a.type === "check") return "チェック";
  if (a.type === "call") return "コール";
  if (a.type === "allin") return "オールイン";
  return (h.currentBet === 0 ? "ベット " : "レイズ ") + bb(a.to);
}

function preNames(sit) {
  const r = { rfi: "オープン", vs_open: "3bet", vs_3bet: "4bet", cold_3bet: "4bet", vs_4bet: "5bet", limped: "レイズ", bb_option: "レイズ" }[sit.type];
  return { f: "フォールド", c: sit.type === "rfi" ? "リンプ" : sit.type === "bb_option" ? "チェック" : "コール", r, a: "オールイン" };
}

const SIT = {
  rfi: (s) => "全員フォールドで回ってきた " + s.pos,
  vs_open: (s) => s.opener + " のオープンに対する " + s.pos + (s.callers ? "（コール " + s.callers + " 人あり）" : ""),
  vs_3bet: (s) => s.pos + " のオープンに " + s.threeBettor + " が3bet",
  cold_3bet: () => "オープンと3betが入った後",
  vs_4bet: () => "4bet以上が入った局面",
  limped: (s) => "リンプ " + s.limpers + " 人の後",
  bb_option: () => "リンプされた BB",
};

function preflop(h, i, a, ctx) {
  const st = preStrategy(ctx.spots, h, i);
  const fr = { ...st.fr };
  const nm = preNames(st.sit);
  let key = a.type === "fold" ? "f" : a.type === "check" || a.type === "call" ? "c" : a.type === "allin" ? "a" : "r";
  // Shoving over a 3bet or more plays like a raise; as an open it does not.
  if (key === "a" && fr.a < 0.03 && st.sit.n >= 2) key = "r";
  const g = grade(fr, key);
  const order = ["r", "a", "c", "f"].filter((k) => fr[k] >= 0.03).sort((x, y) => fr[y] - fr[x]);
  const lines = [];
  lines.push("局面: " + SIT[st.sit.type](st.sit) + "。手札は <b>" + st.cls + "</b>。");
  lines.push(st.cls + " の戦略: " + order.map((k) => nm[k] + " " + band(fr[k])).join(" / ") + "。");
  if (st.src === "range") lines.push("判定: レンジ表「" + st.spot.label + "」" + (st.exact ? "" : "（近い局面のデータで代用）") + "。");
  else lines.push("判定: ハンドの強さ（上位 " + Math.max(1, Math.round(st.p * 100)) + "% 前後）による目安。レンジ表にない局面です。");
  return { ...g, street: 0, src: st.src, spotId: st.src === "range" && st.exact ? st.spot.id : null, cls: st.cls, chosen: nm[key] || nm.r, bestName: nm[g.best], fr, lines };
}

function postflop(h, i, a, ctx) {
  const p = h.players[i];
  const f = decisionFacts(h, i);
  const facing = f.L.toCall > 0;
  const n = f.opps.length;
  const E = equity(p.cards, h.board, f.opps.map((q) => rangeWeight(h, q.seat)), ctx.iters || 600, ctx.rng);
  const river = h.street === 3;
  const valueTh = n === 1 ? 0.6 : n === 2 ? 0.5 : 0.42, medTh = n === 1 ? 0.38 : 0.28;
  const raiseTh = (n === 1 ? 0.72 : 0.62);
  let fr, why;
  if (facing) {
    if (E >= raiseTh) { fr = { b: 0.55, c: 0.45, f: 0 }; why = "勝率が十分に高いので、レイズで価値を取りに行けます（コールでも可）。"; }
    else if (E >= f.need + 0.05) { fr = { c: 0.85, b: 0.1, f: 0.05 }; why = "勝率が必要勝率を上回っているのでコールが基本です。"; }
    else if (E >= f.need - 0.03) { fr = { c: 0.5, f: 0.45, b: f.draw && !river ? 0.15 : 0.05 }; why = "勝率と必要勝率がほぼ同じで、コールもフォールドもありの際どい場面です。"; }
    else if (f.draw && !river && E >= f.need - 0.1) { fr = { c: 0.45, f: 0.4, b: 0.15 }; why = "今の勝率は少し足りませんが、ドローが完成したときに追加で稼げる（インプライドオッズ）ので続行もありです。"; }
    else { fr = { f: 0.9, c: 0.02, b: f.draw && !river ? 0.1 : 0.02 }; why = "必要な勝率に届いていないので、フォールドが基本です。"; }
  } else {
    if (E >= valueTh) { fr = { b: E > 0.9 && !river ? 0.65 : 0.8, c: E > 0.9 && !river ? 0.35 : 0.2 }; why = "相手より強いことが多いので、ベットして弱い手からお金を取りましょう（バリューベット）。"; }
    else if (E >= medTh) { fr = { c: 0.65, b: 0.35 }; why = "中くらいの強さ。チェックでポットを小さく保つのが基本で、薄いベットも混ぜられます。"; }
    else if (f.draw && !river) { fr = { c: 0.55, b: 0.45 }; why = "まだ弱いがドローがあるので、セミブラフのベットもチェックもありです。"; }
    else if (river) { fr = { c: 0.85, b: 0.15 }; why = "リバーで勝ち目が薄い手。基本はチェックで、ときどきブラフを混ぜる程度です。"; }
    else { fr = { c: 0.75, b: 0.25 }; why = "勝ち目が薄く、続けて打つ理由も少ないのでチェックが基本です。"; }
  }
  // All-in is a raise when stacks are short or the hand is very strong; otherwise an oversized bet.
  fr.a = f.spr <= 1.5 || (E >= valueTh + 0.15 && f.spr <= 3) ? fr.b : Math.min(0.02, fr.b);
  if (!facing) delete fr.f;
  const key = a.type === "fold" ? "f" : a.type === "check" || a.type === "call" ? "c" : a.type === "allin" ? "a" : "b";
  const g = grade(fr, key);
  const nm = { f: "フォールド", c: facing ? "コール" : "チェック", b: facing ? "レイズ" : "ベット", a: "オールイン" };
  const lines = [];
  lines.push(STREET[h.street] + ": あなたの手は <b>" + describe(p.cards, h.board) + "</b>。");
  lines.push("推定勝率 <b>約 " + pc(E) + "</b>（残り " + n + " 人の、ここまでのアクションから想定したレンジに対して）。");
  if (facing) lines.push("コールに必要な勝率 <b>" + pc(f.need) + "</b>（ポット " + bb(f.pot) + " に " + bb(f.L.toCall) + " 払う）。");
  lines.push(why);
  if (key === "a" && fr.a < 0.03) lines.push("オールインはスタックに対して大きすぎます。弱い手は降りて、強い手だけが残る打ち方になります。");
  return { ...g, street: h.street, src: "equity", eq: E, need: f.need, chosen: nm[key], bestName: nm[g.best], fr, lines };
}

/**
 * Judge the action `a` the hero is about to take in hand h (hero = player to act).
 * ctx: { spots, rng, iters }. Returns { v, score, chosen, bestName, lines, ... }.
 */
export function coach(h, a, ctx) {
  const i = h.toAct;
  return h.street === 0 ? preflop(h, i, a, ctx) : postflop(h, i, a, ctx);
}
