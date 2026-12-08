/**
 * Hand gesture detection for iPhone / TikTok-style webcam effects (Web port).
 *
 * Core gestures (2 hands):
 *   - 'rain'  : Two thumbs down (2 jempol ke bawah)
 *   - 'love'  : Two-hand heart (tangan bentuk love)
 *   - 'laser' : Two rock-on hands (2 tangan rock / metal)
 *
 * Bonus iPhone FaceTime Reaction gestures (2 hands):
 *   - 'fireworks' : Two thumbs up (2 jempol ke atas)
 *   - 'confetti'  : Two peace / V signs (2 tangan peace)
 */

export const LM = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_DIP: 7,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_DIP: 11,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_DIP: 15,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_DIP: 19,
  PINKY_TIP: 20,
};

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17],
];

function pt(lm, idx, w, h) {
  const p = lm[idx];
  return [p.x * w, p.y * h];
}

function dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function handScale(lm, w, h) {
  const wrist = pt(lm, LM.WRIST, w, h);
  const midMcp = pt(lm, LM.MIDDLE_MCP, w, h);
  const idxMcp = pt(lm, LM.INDEX_MCP, w, h);
  const pnkMcp = pt(lm, LM.PINKY_MCP, w, h);
  return Math.max(dist(wrist, midMcp), dist(idxMcp, pnkMcp), 1.0);
}

function fingerExtended(lm, tipI, pipI, mcpI, w, h) {
  const wrist = pt(lm, LM.WRIST, w, h);
  const mcp = pt(lm, mcpI, w, h);
  const pip = pt(lm, pipI, w, h);
  const tip = pt(lm, tipI, w, h);
  return dist(wrist, tip) > dist(wrist, pip) * 1.12 && dist(mcp, tip) > dist(mcp, pip) * 1.25;
}

function fingerFolded(lm, tipI, pipI, mcpI, w, h) {
  const wrist = pt(lm, LM.WRIST, w, h);
  const mcp = pt(lm, mcpI, w, h);
  const pip = pt(lm, pipI, w, h);
  const tip = pt(lm, tipI, w, h);
  return dist(wrist, tip) < dist(wrist, pip) * 1.12 || dist(mcp, tip) < dist(mcp, pip) * 1.22;
}

export function isThumbDown(lm, w, h) {
  const scale = handScale(lm, w, h);
  const foldedCount =
    (fingerFolded(lm, LM.INDEX_TIP, LM.INDEX_PIP, LM.INDEX_MCP, w, h) ? 1 : 0) +
    (fingerFolded(lm, LM.MIDDLE_TIP, LM.MIDDLE_PIP, LM.MIDDLE_MCP, w, h) ? 1 : 0) +
    (fingerFolded(lm, LM.RING_TIP, LM.RING_PIP, LM.RING_MCP, w, h) ? 1 : 0) +
    (fingerFolded(lm, LM.PINKY_TIP, LM.PINKY_PIP, LM.PINKY_MCP, w, h) ? 1 : 0);
  if (foldedCount < 3) return false;

  const thumbMcp = pt(lm, LM.THUMB_MCP, w, h);
  const thumbIp = pt(lm, LM.THUMB_IP, w, h);
  const thumbTip = pt(lm, LM.THUMB_TIP, w, h);
  const idxMcp = pt(lm, LM.INDEX_MCP, w, h);

  const dy = thumbTip[1] - thumbMcp[1];
  const dx = Math.abs(thumbTip[0] - thumbMcp[0]);
  if (dy <= 0.35 * scale) return false;
  if (thumbTip[1] <= thumbIp[1]) return false;
  if (dy < 0.65 * dx) return false;

  const otherYs = [
    LM.INDEX_MCP, LM.MIDDLE_MCP, LM.RING_MCP, LM.PINKY_MCP, LM.INDEX_PIP, LM.MIDDLE_PIP,
  ].map((i) => pt(lm, i, w, h)[1]);

  if (thumbTip[1] < Math.max(...otherYs) - 0.10 * scale) return false;
  if (dist(thumbTip, idxMcp) < 0.45 * scale) return false;
  return true;
}

export function isThumbUp(lm, w, h) {
  const scale = handScale(lm, w, h);
  const foldedCount =
    (fingerFolded(lm, LM.INDEX_TIP, LM.INDEX_PIP, LM.INDEX_MCP, w, h) ? 1 : 0) +
    (fingerFolded(lm, LM.MIDDLE_TIP, LM.MIDDLE_PIP, LM.MIDDLE_MCP, w, h) ? 1 : 0) +
    (fingerFolded(lm, LM.RING_TIP, LM.RING_PIP, LM.RING_MCP, w, h) ? 1 : 0) +
    (fingerFolded(lm, LM.PINKY_TIP, LM.PINKY_PIP, LM.PINKY_MCP, w, h) ? 1 : 0);
  if (foldedCount < 3) return false;

  const thumbMcp = pt(lm, LM.THUMB_MCP, w, h);
  const thumbIp = pt(lm, LM.THUMB_IP, w, h);
  const thumbTip = pt(lm, LM.THUMB_TIP, w, h);
  const idxMcp = pt(lm, LM.INDEX_MCP, w, h);

  const dy = thumbMcp[1] - thumbTip[1];
  const dx = Math.abs(thumbTip[0] - thumbMcp[0]);
  if (dy <= 0.35 * scale) return false;
  if (thumbTip[1] >= thumbIp[1]) return false;
  if (dy < 0.65 * dx) return false;

  const otherYs = [
    LM.INDEX_MCP, LM.MIDDLE_MCP, LM.RING_MCP, LM.PINKY_MCP, LM.INDEX_PIP, LM.MIDDLE_PIP,
  ].map((i) => pt(lm, i, w, h)[1]);

  if (thumbTip[1] > Math.min(...otherYs) + 0.10 * scale) return false;
  if (dist(thumbTip, idxMcp) < 0.45 * scale) return false;
  return true;
}

export function isRock(lm, w, h) {
  const idxExt = fingerExtended(lm, LM.INDEX_TIP, LM.INDEX_PIP, LM.INDEX_MCP, w, h);
  const pnkExt = fingerExtended(lm, LM.PINKY_TIP, LM.PINKY_PIP, LM.PINKY_MCP, w, h);
  const midFold = fingerFolded(lm, LM.MIDDLE_TIP, LM.MIDDLE_PIP, LM.MIDDLE_MCP, w, h);
  const rngFold = fingerFolded(lm, LM.RING_TIP, LM.RING_PIP, LM.RING_MCP, w, h);
  if (!(idxExt && pnkExt && midFold && rngFold)) return false;

  const idxUp = pt(lm, LM.INDEX_TIP, w, h)[1] < pt(lm, LM.INDEX_PIP, w, h)[1];
  const pnkUp = pt(lm, LM.PINKY_TIP, w, h)[1] < pt(lm, LM.PINKY_PIP, w, h)[1];
  return idxUp && pnkUp;
}

export function isPeace(lm, w, h) {
  const scale = handScale(lm, w, h);
  const idxExt = fingerExtended(lm, LM.INDEX_TIP, LM.INDEX_PIP, LM.INDEX_MCP, w, h);
  const midExt = fingerExtended(lm, LM.MIDDLE_TIP, LM.MIDDLE_PIP, LM.MIDDLE_MCP, w, h);
  const rngFold = fingerFolded(lm, LM.RING_TIP, LM.RING_PIP, LM.RING_MCP, w, h);
  const pnkFold = fingerFolded(lm, LM.PINKY_TIP, LM.PINKY_PIP, LM.PINKY_MCP, w, h);
  if (!(idxExt && midExt && rngFold && pnkFold)) return false;

  const idxTip = pt(lm, LM.INDEX_TIP, w, h);
  const midTip = pt(lm, LM.MIDDLE_TIP, w, h);
  const idxPip = pt(lm, LM.INDEX_PIP, w, h);
  const midPip = pt(lm, LM.MIDDLE_PIP, w, h);
  if (!(idxTip[1] < idxPip[1] && midTip[1] < midPip[1])) return false;
  return dist(idxTip, midTip) > 0.22 * scale;
}

export function detectTwoHandHeart(hands, w, h) {
  if (!hands || hands.length < 2) return null;
  const [h1, h2] = hands;
  const avgScale = 0.5 * (handScale(h1, w, h) + handScale(h2, w, h));

  const idx1 = pt(h1, LM.INDEX_TIP, w, h);
  const idx2 = pt(h2, LM.INDEX_TIP, w, h);
  const thb1 = pt(h1, LM.THUMB_TIP, w, h);
  const thb2 = pt(h2, LM.THUMB_TIP, w, h);
  const w1 = pt(h1, LM.WRIST, w, h);
  const w2 = pt(h2, LM.WRIST, w, h);

  if (dist(idx1, idx2) > 0.95 * avgScale || dist(thb1, thb2) > 0.95 * avgScale) return null;
  if (dist(w1, w2) < 0.70 * avgScale) return null;

  const avgIdxY = 0.5 * (idx1[1] + idx2[1]);
  const avgThbY = 0.5 * (thb1[1] + thb2[1]);
  if (avgThbY - avgIdxY < 0.25 * avgScale) return null;

  const avgArchY = 0.5 * (pt(h1, LM.INDEX_DIP, w, h)[1] + pt(h2, LM.INDEX_DIP, w, h)[1]);
  if (avgArchY > avgThbY - 0.15 * avgScale) return null;

  if (isThumbDown(h1, w, h) || isThumbDown(h2, w, h)) return null;

  return [
    0.25 * (idx1[0] + idx2[0] + thb1[0] + thb2[0]),
    0.25 * (idx1[1] + idx2[1] + thb1[1] + thb2[1]),
  ];
}

export function classifyHands(hands, w, h) {
  if (!hands || hands.length < 2) return { gesture: null, origin: null };
  const [h1, h2] = hands;

  const heartCenter = detectTwoHandHeart(hands, w, h);
  if (heartCenter) return { gesture: 'love', origin: heartCenter };

  if (isRock(h1, w, h) && isRock(h2, w, h)) {
    return { gesture: 'laser', origin: [w * 0.5, h * 0.35] };
  }

  if (isThumbDown(h1, w, h) && isThumbDown(h2, w, h)) {
    return { gesture: 'rain', origin: [w * 0.5, h * 0.12] };
  }

  if (isThumbUp(h1, w, h) && isThumbUp(h2, w, h)) {
    return { gesture: 'fireworks', origin: [w * 0.5, h * 0.45] };
  }

  if (isPeace(h1, w, h) && isPeace(h2, w, h)) {
    return { gesture: 'confetti', origin: [w * 0.5, h * 0.20] };
  }

  return { gesture: null, origin: null };
}

export class GestureTracker {
  constructor({ holdSeconds = 0.25, lingerSeconds = 2.8, dropoutGrace = 0.14 } = {}) {
    this.holdSeconds = holdSeconds;
    this.lingerSeconds = lingerSeconds;
    this.dropoutGrace = dropoutGrace;

    this._candidate = null;
    this._candidateStart = 0;
    this._candidateLastSeen = 0;
    this._active = null;
    this._activeUntil = 0;
    this._origin = null;
  }

  triggerManual(gesture, origin = null, now = performance.now() / 1000) {
    this._active = gesture;
    this._activeUntil = now + this.lingerSeconds + 1.4;
    this._origin = origin;
  }

  clear() {
    this._candidate = null;
    this._active = null;
    this._activeUntil = 0;
    this._origin = null;
  }

  update(hands, w, h, now = performance.now() / 1000) {
    const { gesture: raw, origin } = classifyHands(hands, w, h);
    let holdProgress = 0;

    if (raw) {
      if (raw === this._candidate) {
        this._candidateLastSeen = now;
      } else {
        this._candidate = raw;
        this._candidateStart = now;
        this._candidateLastSeen = now;
      }
      const held = now - this._candidateStart;
      holdProgress = Math.min(1, held / Math.max(this.holdSeconds, 1e-4));

      if (held >= this.holdSeconds) {
        this._active = raw;
        this._activeUntil = now + this.lingerSeconds;
        if (origin) this._origin = origin;
      } else if (raw === this._active && origin) {
        this._origin = origin;
        this._activeUntil = now + this.lingerSeconds;
      }
    } else if (this._candidate && now - this._candidateLastSeen > this.dropoutGrace) {
      this._candidate = null;
    }

    if (this._active && now > this._activeUntil) {
      this._active = null;
    }

    return {
      rawGesture: raw,
      activeGesture: this._active,
      origin: this._origin,
      holdProgress,
    };
  }
}
