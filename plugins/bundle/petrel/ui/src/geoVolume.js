// Orthographic, depth-buffered rendering for the workbench. The model uses
// metres and positive-down depth. No WebGL, third-party renderer or requests.
export function volumeGeometry(model) {
  const { d, nx, ny, n } = model;
  const nodes = d.corner_grid;
  const w = nodes.i.length,
    h = nodes.j.length,
    plane = w * h;
  const precision = nodes.z_f64le ? 8 : 4;
  const bytes = Uint8Array.from(atob(nodes.z_f64le || nodes.z_f32le), (ch) =>
    ch.charCodeAt(0),
  );
  if (bytes.length !== precision * (d.nz + 1) * plane)
    throw Error("角点数与网格层数不匹配");
  const view = new DataView(bytes.buffer);
  const vertices = new Float64Array((3 * bytes.length) / precision);
  for (let v = 0; v < bytes.length / precision; v++) {
    vertices[3 * v] = d.x[nodes.i[v % w]];
    vertices[3 * v + 1] = d.y[nodes.j[Math.floor(v / w) % h]];
    vertices[3 * v + 2] =
      precision === 4
        ? view.getFloat32(v * 4, true)
        : view.getFloat64(v * 8, true);
  }
  const ci = d.i.map((i) => nodes.i.indexOf(i - 1));
  const cj = d.j.map((j) => nodes.j.indexOf(j - 1));
  const active = new Uint8Array(n * d.nz);
  const base = new Uint32Array(n * d.nz);
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (let p = 0; p < active.length; p++) {
    if (!Number.isFinite(d.porosity_pct[p])) continue;
    active[p] = 1;
    const i = p % nx,
      j = Math.floor(p / nx) % ny,
      k = Math.floor(p / n);
    const a = k * plane + cj[j] * w + ci[i];
    base[p] = a;
    for (const v of [a, a + 1, a + w, a + w + 1]) {
      lo[0] = Math.min(lo[0], vertices[3 * v]);
      lo[1] = Math.min(lo[1], vertices[3 * v + 1]);
      lo[2] = Math.min(lo[2], vertices[3 * v + 2]);
      hi[0] = Math.max(hi[0], vertices[3 * v]);
      hi[1] = Math.max(hi[1], vertices[3 * v + 1]);
      hi[2] = Math.max(hi[2], vertices[3 * (v + plane) + 2]);
    }
  }
  const center = lo.map((v, i) => (v + hi[i]) / 2);
  for (let p = 0; p < vertices.length; p++) vertices[p] -= center[p % 3];
  return {
    vertices,
    active,
    base,
    w,
    plane,
    lo,
    hi,
    span: hi.map((v, i) => v - lo[i]),
  };
}

// Clip first and generate only exposed faces. Non-consecutive I/J samples
// must not be joined across gaps. Inactive neighbours expose real sidewalls.
export function exterior(model, g, { axis, keep, index }) {
  const { d, nx, ny, n } = model;
  const { w, plane, base } = g;
  const live = g.active.slice();
  const faces = [];
  let count = 0;
  if (axis !== "none") {
    for (let p = 0; p < live.length; p++) {
      const v =
        axis === "i"
          ? p % nx
          : axis === "j"
          ? Math.floor(p / nx) % ny
          : Math.floor(p / n);
      if (
        keep === "one" ? v !== index : keep === "lower" ? v > index : v < index
      )
        live[p] = 0;
    }
  }
  for (let p = 0; p < live.length; p++) {
    if (!live[p]) continue;
    count++;
    const i = p % nx,
      j = Math.floor(p / nx) % ny;
    const a = base[p],
      b = a + 1,
      c = b + w,
      e = a + w;
    const u = a + plane,
      v = b + plane,
      r = c + plane,
      t = e + plane;
    if (!live[p - n]) faces.push(p, a, b, c, e, 1);
    if (!live[p + n]) faces.push(p, u, v, r, t, 0.7);
    if (!i || d.i[i] !== d.i[i - 1] + 1 || !live[p - 1])
      faces.push(p, a, e, t, u, 0.89);
    if (i === nx - 1 || d.i[i] + 1 !== d.i[i + 1] || !live[p + 1])
      faces.push(p, b, c, r, v, 0.83);
    if (!j || d.j[j] !== d.j[j - 1] + 1 || !live[p - nx])
      faces.push(p, a, b, v, u, 0.72);
    if (j === ny - 1 || d.j[j] + 1 !== d.j[j + 1] || !live[p + nx])
      faces.push(p, e, c, r, t, 0.76);
  }
  return { faces, live, count };
}

export function volumeColors(model, field) {
  const { scales, values, n } = model;
  const scale = scales[field];
  const ctx = document.createElement("canvas").getContext("2d");
  const cache = new Map();
  const colors = new Uint32Array(model.d.porosity_pct.length);
  for (let p = 0; p < colors.length; p++) {
    const value =
      values[field][field === "thickness" || field === "top" ? p % n : p];
    if (!Number.isFinite(value)) {
      colors[p] = 0xe1e9ed;
      continue;
    }
    const key =
      field === "lith" || scale.codes
        ? value
        : Math.round(
            (255 * (value - scale.min)) / (scale.max - scale.min || 1),
          );
    if (!cache.has(key)) {
      ctx.fillStyle = scale.color(value);
      cache.set(key, parseInt(ctx.fillStyle.slice(1), 16));
    }
    colors[p] = cache.get(key);
  }
  return colors;
}

function projection(span, camera, width, height) {
  const az = (camera.yaw * Math.PI) / 180,
    el = (camera.pitch * Math.PI) / 180;
  const ca = Math.cos(az),
    sa = Math.sin(az),
    ce = Math.cos(el),
    se = Math.sin(el);
  const [x, y, z] = span;
  const across = x * Math.abs(ca) + y * Math.abs(sa);
  const tall =
    (x * Math.abs(sa) + y * Math.abs(ca)) * Math.abs(se) +
    z * camera.vertical * ce;
  const scale =
    camera.zoom * Math.min((width * 0.9) / across, (height * 0.86) / tall);
  return {
    scale,
    ox: width * (0.5 + camera.panX),
    oy: height * (0.5 + camera.panY),
    // Rows of an orthogonal camera frame. Larger view depth is closer.
    x: [ca, -sa * se, -sa * ce],
    y: [-sa, -ca * se, -ca * ce],
    z: [0, ce, -se],
  };
}

function triangle(screen, a, b, c, id, shade, rgb, buffer) {
  const { w, h, pixels, pick, depth } = buffer;
  const x = screen[a],
    y = screen[a + 1],
    z = screen[a + 2];
  const bx = screen[b] - x,
    by = screen[b + 1] - y,
    bz = screen[b + 2] - z;
  const cx = screen[c] - x,
    cy = screen[c + 1] - y,
    cz = screen[c + 2] - z;
  const det = bx * cy - cx * by;
  if (Math.abs(det) < 1e-6) return;
  const minX = Math.max(0, Math.ceil(x + Math.min(0, bx, cx) - 0.5));
  const maxX = Math.min(w - 1, Math.floor(x + Math.max(0, bx, cx) - 0.5));
  const minY = Math.max(0, Math.ceil(y + Math.min(0, by, cy) - 0.5));
  const maxY = Math.min(h - 1, Math.floor(y + Math.max(0, by, cy) - 0.5));
  const dx = cy / det,
    dy = -cx / det,
    ex = -by / det,
    ey = bx / det;
  const red = (rgb >> 16) * shade,
    green = ((rgb >> 8) & 255) * shade,
    blue = (rgb & 255) * shade;
  for (let j = minY; j <= maxY; j++) {
    let u = (minX + 0.5 - x) * dx + (j + 0.5 - y) * dy,
      v = (minX + 0.5 - x) * ex + (j + 0.5 - y) * ey;
    for (let i = minX; i <= maxX; i++, u += dx, v += ex) {
      if (u < -1e-7 || v < -1e-7 || u + v > 1.0000001) continue;
      const index = j * w + i,
        dist = z + bz * u + cz * v;
      if (dist <= depth[index]) continue;
      depth[index] = dist;
      pick[index] = id;
      const base = index * 4;
      pixels[base] = red;
      pixels[base + 1] = green;
      pixels[base + 2] = blue;
      pixels[base + 3] = 255;
    }
  }
}

function annotation(ctx, projection, w, h) {
  const { scale, x, y, z } = projection;
  ctx.save();
  const ratio = w / Math.max(400, Math.min(ctx.canvas.clientWidth, 760));
  ctx.scale(ratio, ratio);
  ctx.font = "600 13px Segoe UI, sans-serif";
  ctx.lineCap = "round";
  ctx.lineWidth = 2.2;
  const floor = h / ratio - 28;
  ctx.fillStyle = "#ffffffdd";
  ctx.fillRect(10, 10, 99, 98);
  for (const [vec, label, color] of [
    [x, "X", "#ac3a2e"],
    [y, "Y", "#007866"],
    [z, "D", "#275db3"],
  ]) {
    const dx = vec[0],
      dy = vec[1];
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(59, 58);
    ctx.lineTo(59 + dx * 32, 58 + dy * 32);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillText(label, 59 + 42 * dx, 63 + 42 * dy);
  }
  const max = (115 * ratio) / scale,
    pow = 10 ** Math.floor(Math.log10(max));
  const metres = pow * (max / pow >= 5 ? 5 : max / pow >= 2 ? 2 : 1);
  const length = (metres * scale) / ratio;
  ctx.fillStyle = "#ffffffdd";
  ctx.fillRect(10, floor - 25, length + 25, 42);
  ctx.strokeStyle = "#18374b";
  ctx.fillStyle = ctx.strokeStyle;
  ctx.beginPath();
  ctx.moveTo(22, floor - 3);
  ctx.lineTo(22, floor + 5);
  ctx.lineTo(22 + length, floor + 5);
  ctx.lineTo(22 + length, floor - 3);
  ctx.stroke();
  ctx.fillText(metres + " m", 22 + length / 2, floor - 8);
  ctx.restore();
}

export function drawVolume(canvas, g, mesh, camera, colors, selected, edges) {
  const w = canvas.width,
    h = canvas.height;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(w, h),
    pixels = image.data;
  const pick = new Int32Array(w * h).fill(-1);
  const buffer = {
    w,
    h,
    pixels,
    pick,
    depth: new Float32Array(w * h).fill(-Infinity),
  };
  const proj = projection(g.span, camera, w, h);
  const { x, y, z, ox, oy, scale } = proj;
  const screen = new Float32Array(g.vertices.length);
  for (let a = 0; a < screen.length; a += 3) {
    const u = g.vertices[a],
      v = g.vertices[a + 1],
      d = g.vertices[a + 2] * camera.vertical;
    screen[a] = ox + scale * (x[0] * u + y[0] * v);
    screen[a + 1] = oy + scale * (x[1] * u + y[1] * v + z[1] * d);
    screen[a + 2] = x[2] * u + y[2] * v + z[2] * d;
  }
  const { faces } = mesh;
  for (let f = 0; f < faces.length; f += 6) {
    const id = faces[f],
      a = faces[f + 1] * 3,
      b = faces[f + 2] * 3,
      c = faces[f + 3] * 3,
      d = faces[f + 4] * 3;
    const rgb = colors[id],
      shade = faces[f + 5];
    triangle(screen, a, b, c, id, shade, rgb, buffer);
    triangle(screen, a, c, d, id, shade, rgb, buffer);
  }
  let visible = false;
  for (let t = 0; t < pick.length; t++) {
    const id = pick[t];
    if (id < 0) continue;
    if (id === selected) visible = true;
    const right = pick[t + 1],
      down = pick[t + w];
    const p = t * 4;
    if (
      id === selected &&
      (id !== right || id !== down || id !== pick[t - 1] || id !== pick[t - w])
    ) {
      pixels[p] = 255;
      pixels[p + 1] = 248;
      pixels[p + 2] = 201;
    } else if (edges && (id !== right || id !== down)) {
      pixels[p] *= 0.78;
      pixels[p + 1] *= 0.78;
      pixels[p + 2] *= 0.78;
    }
  }
  ctx.putImageData(image, 0, 0);
  annotation(ctx, proj, w, h);
  return { pick, visible };
}
