// Explanations shown after an answer: neighbouring hands and short concept notes.
import { R } from "./range.js";
import { potOdds, fmtBB } from "./spot.js";

const ri = (c) => R.indexOf(c);
const pc = (x) => Math.round(x * 100) + "%";

/** Hands next to `cls` on the chart: kicker one up / one down, and the other suitedness. */
export function neighbors(cls) {
  const a = ri(cls[0]), b = ri(cls[1]);
  const out = [];
  if (a === b) {
    if (a > 0) out.push(R[a - 1] + R[a - 1]);
    if (a < 12) out.push(R[a + 1] + R[a + 1]);
    return out;
  }
  const s = cls[2];
  if (b - 1 > a) out.push(R[a] + R[b - 1] + s);
  if (b < 12) out.push(R[a] + R[b + 1] + s);
  out.push(R[a] + R[b] + (s === "s" ? "o" : "s"));
  return out;
}

const BROADWAY = (c) => ri(c) <= ri("T");

/**
 * Short, rule-based notes about why this hand plays the way it does.
 * They describe general principles, not solver output.
 */
export function conceptNotes(sp, cls, fr) {
  const notes = [];
  const pair = cls[0] === cls[1];
  const suited = cls[2] === "s";
  const hi = cls[0], lo = cls[1];
  const play = fr.c + fr.r + fr.a;

  const po = potOdds(sp);
  if (po) notes.push("コールに必要な勝率は約 " + pc(po.need) + "（ポット " + fmtBB(po.pot) + " に " + fmtBB(po.call) + " を払う）。");

  if (sp.kind === "vs_open" && sp.hero === "BB")
    notes.push("BBは1bbを払い済みでオッズが良く、最後に行動できるため、他の席より広く守ります。");
  if (sp.kind === "vs_open" && sp.hero === "SB" && sp.pct.c < sp.pct.r)
    notes.push("SBはフロップ以降ずっとポジションが悪いので、コールより「3betかフォールド」に寄せるのが基本です。");
  if (sp.kind === "rfi" && sp.hero === "UTG")
    notes.push("後ろに5人残っているので、UTGのオープンは最もタイトです。");
  if (sp.kind === "rfi" && sp.hero === "BTN")
    notes.push("BTNはフロップ以降ほぼ必ずポジションを取れるので、最も広くオープンできます。");

  if (hi === "A" && suited && ri(lo) >= ri("5") && fr.r + fr.a >= 0.3 && sp.kind !== "rfi")
    notes.push("A5s〜A2sはAを持つことで相手のAA・AKを減らし（ブロッカー）、ホイールやナッツフラッシュも狙えるため、ブラフのレイズ役に向きます。");
  if (pair && ri(hi) >= ri("6") && fr.c >= 0.3 && sp.kind !== "rfi")
    notes.push("小さいポケットペアはフロップでセットになる約12%で大きく勝つことを狙うコールです。");
  if (pair && ri(hi) <= ri("Q") && fr.r + fr.a >= 0.6)
    notes.push("最上位のハンドなので、レイズしてポットを大きくする（バリュー）のが基本です。");
  if (cls === "AKs" || cls === "AKo") {
    if (fr.r + fr.a >= 0.6) notes.push("AKはAA・KKを減らすブロッカーとエクイティを両立する、レイズの中心ハンドです。");
  }
  if (suited && !pair && Math.abs(ri(hi) - ri(lo)) <= 2 && ri(hi) >= ri("T") && play >= 0.4)
    notes.push("スーテッドコネクターはストレートやフラッシュを作りやすく、100bbの深さで価値が出ます。");
  if (!suited && !pair && BROADWAY(hi) && BROADWAY(lo) && sp.kind === "vs_open" && ["UTG", "HJ"].includes(sp.opener) && fr.f >= 0.6)
    notes.push(cls + " のようなオフスートの絵札は、前の席の強いレンジ（AK・AQ・KQなど）に支配されやすく、トップペアでも負けやすいです。");

  return notes.slice(0, 4);
}

/** One-sentence comparison against the other suitedness, when it plays clearly differently. */
export function suitednessNote(sp, cls) {
  if (cls[0] === cls[1]) return null;
  const other = cls.slice(0, 2) + (cls[2] === "s" ? "o" : "s");
  const a = sp.hands[cls], b = sp.hands[other];
  const pa = 1 - a.f, pb = 1 - b.f;
  if (Math.abs(pa - pb) < 0.35) return null;
  return cls[2] === "s"
    ? other + " は参加 " + pc(pb) + " だけ。スーテッドはフラッシュの可能性とプレイしやすさの分、価値が上がります。"
    : other + " なら参加 " + pc(pb) + "。オフスートはフラッシュがない分、同じランクでも一段弱くなります。";
}
