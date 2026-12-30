// ==========================================
// ESSAYTOWN PURE 60FPS SMOOTH MOTION ENGINE
// - Quadratic Bezier corner rounding along road polylines
// - Smoothstep ease-in / ease-out walking speed
// - Horizontal tangent hysteresis to prevent mirror-flip twitching
// - C-infinity sin^2 body bob & 1:1 phase-locked feet/arms (zero CSS/RAF conflict)
// - Zero em-dash policy.
// ==========================================

export function findNearestGraphNode(graph, x, y) {
  if (!graph?.nodes) return null;
  let bestKey = graph.defaultNode || Object.keys(graph.nodes)[0];
  let bestDist = Infinity;
  for (const [key, [nx, ny]] of Object.entries(graph.nodes)) {
    const d = Math.hypot(nx - x, ny - y);
    if (d < bestDist) {
      bestDist = d;
      bestKey = key;
    }
  }
  return bestKey;
}

export function findRoadPath(graph, fromNode, toNode) {
  if (!graph || !graph.nodes[toNode]) return [];
  if (!fromNode || !graph.nodes[fromNode] || fromNode === toNode) return [graph.nodes[toNode]];
  const adj = {};
  for (const k of Object.keys(graph.nodes)) adj[k] = [];
  for (const [a, b] of graph.edges) {
    adj[a]?.push(b);
    adj[b]?.push(a);
  }
  const queue = [[fromNode]];
  const visited = new Set([fromNode]);
  while (queue.length > 0) {
    const path = queue.shift();
    const cur = path[path.length - 1];
    if (cur === toNode) return path.map(n => graph.nodes[n]);
    for (const nxt of adj[cur] || []) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push([...path, nxt]);
      }
    }
  }
  return [graph.nodes[fromNode], graph.nodes[toNode]];
}

export function buildPolylineMetrics(points) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len > 0.01) {
      segs.push({ x1, y1, x2, y2, len, dx: (x2 - x1) / len, dy: (y2 - y1) / len, start: total });
      total += len;
    }
  }
  return { segs, total };
}

export function samplePolylineAt(metrics, dist) {
  if (!metrics?.segs?.length) return { x: 0, y: 0, dx: 1, dy: 0 };
  const clamped = Math.max(0, Math.min(metrics.total, dist));
  for (const s of metrics.segs) {
    if (clamped <= s.start + s.len) {
      const t = (clamped - s.start) / s.len;
      return {
        x: s.x1 + (s.x2 - s.x1) * t,
        y: s.y1 + (s.y2 - s.y1) * t,
        dx: s.dx,
        dy: s.dy
      };
    }
  }
  const last = metrics.segs[metrics.segs.length - 1];
  return { x: last.x2, y: last.y2, dx: last.dx, dy: last.dy };
}

export function roundPolylineCorners(points, cornerRadius = 26, stepsPerCorner = 5) {
  if (!Array.isArray(points) || points.length <= 2) return points ? points.map(p => [p[0], p[1]]) : [];
  const out = [[points[0][0], points[0][1]]];
  for (let i = 1; i < points.length - 1; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const c = points[i + 1];
    const v1x = a[0] - b[0];
    const v1y = a[1] - b[1];
    const v2x = c[0] - b[0];
    const v2y = c[1] - b[1];
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);
    if (len1 < 2 || len2 < 2) {
      out.push([b[0], b[1]]);
      continue;
    }
    const d = Math.min(cornerRadius, len1 * 0.38, len2 * 0.38);
    const p1 = [b[0] + (v1x / len1) * d, b[1] + (v1y / len1) * d];
    const p2 = [b[0] + (v2x / len2) * d, b[1] + (v2y / len2) * d];
    out.push(p1);
    for (let s = 1; s < stepsPerCorner; s += 1) {
      const t = s / stepsPerCorner;
      const omt = 1 - t;
      const qx = omt * omt * p1[0] + 2 * omt * t * b[0] + t * t * p2[0];
      const qy = omt * omt * p1[1] + 2 * omt * t * b[1] + t * t * p2[1];
      out.push([qx, qy]);
    }
    out.push(p2);
  }
  const last = points[points.length - 1];
  out.push([last[0], last[1]]);
  return out;
}

export function buildSmoothWalkPath(graph, curX, curY, targetNode, cornerRadius = 24, stepsPerCorner = 5) {
  const startNode = findNearestGraphNode(graph, curX, curY) || targetNode;
  const raw = findRoadPath(graph, startNode, targetNode);
  if (!raw.length) {
    const pts = [[curX, curY]];
    return { points: pts, metrics: buildPolylineMetrics(pts) };
  }
  const pts = raw.map(p => [p[0], p[1]]);
  pts[0] = [curX, curY];

  // Prune only genuinely tiny first hops or >110-degree backtracking starts (keep real 90-degree road turns!)
  while (pts.length >= 3) {
    const [ax, ay] = pts[0];
    const [bx, by] = pts[1];
    const [cx, cy] = pts[2];
    const v1x = bx - ax;
    const v1y = by - ay;
    const v2x = cx - bx;
    const v2y = cy - by;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);
    const distAC = Math.hypot(cx - ax, cy - ay);
    const distBC = len2;
    const cosAngle = (len1 > 0.01 && len2 > 0.01) ? (v1x * v2x + v1y * v2y) / (len1 * len2) : 1;
    // cos(110 deg) ~= -0.342
    if (len1 < 10 || (distAC < distBC && cosAngle < -0.342)) {
      pts.splice(1, 1);
    } else {
      break;
    }
  }

  const rounded = roundPolylineCorners(pts, cornerRadius, stepsPerCorner);
  return { points: rounded, metrics: buildPolylineMetrics(rounded) };
}

function smoothstep(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

export function computeEasedWalkSpeed(distTraveled, totalDist, baseSpeed = 215) {
  const total = Math.max(1, totalDist);
  const d = Math.max(0, Math.min(total, distTraveled));
  const easeIn = d < 32 ? (0.5 + 0.5 * smoothstep(d / 32)) : 1.0;
  const remain = total - d;
  const easeOut = remain < 42 ? (0.42 + 0.58 * smoothstep(remain / 42)) : 1.0;
  return baseSpeed * Math.min(easeIn, easeOut);
}

export function computeWalkFacing(currentFacing, tangentDx, lookaheadDx = 0, threshold = 0.28) {
  const cur = currentFacing >= 0 ? 1 : -1;
  if (Math.abs(tangentDx) >= threshold) {
    // Only commit flip if lookahead agrees or isn't sharply reversing back
    if (lookaheadDx !== 0 && tangentDx * lookaheadDx < -0.15) return cur;
    return tangentDx > 0 ? 1 : -1;
  }
  return cur;
}

export function computeSmoothWalkGait(walkPhase) {
  const s = Math.sin(walkPhase);
  return {
    bodyBobY: -(s * s) * 2.6,
    bodyTiltDeg: s * 2.0,
    footLY: -Math.max(0, s) * 3.8,
    footRY: -Math.max(0, -s) * 3.8,
    armLRot: s * 14,
    armRRot: -s * 14
  };
}
