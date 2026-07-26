// Pure WebGL god rays shader — no Three.js dependency needed
const canvas = document.createElement('canvas');
canvas.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%';
document.body.appendChild(canvas);

const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
if (!gl) { document.body.textContent = 'WebGL not supported'; }

// ---- helpers ----
function compile(type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
    throw new Error(gl.getShaderInfoLog(sh));
  return sh;
}

function link(vs, fs) {
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(prog));
  return prog;
}

// ---- fullscreen quad ----
const buf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, buf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);

const VERT = `
attribute vec2 a_pos;
varying vec2 vUv;
void main() {
  vUv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

// ---- Pass 1: render scene (light + occluders) to texture ----
const SCENE_FRAG = `
precision highp float;
varying vec2 vUv;
uniform float time;
uniform float aspect;

float sdCircle(vec2 p, vec2 c, float r) {
  return length(p - c) - r;
}
float sdBox(vec2 p, vec2 c, vec2 h) {
  vec2 d = abs(p - c) - h;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

void main() {
  vec2 uv = vUv;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

  // animated light position
  float lx = (0.5 + sin(time * 0.25) * 0.12 - 0.5) * aspect;
  float ly = (0.72 + cos(time * 0.18) * 0.06) - 0.5;
  vec2 lightPos = vec2(lx, ly);

  // light disc
  float lightDisc = sdCircle(p, lightPos, 0.08);

  // occluders (black shapes)
  float occ1 = sdCircle(p, vec2(-0.3, -0.08), 0.14);
  float occ2 = sdBox(p, vec2(0.35, -0.05), vec2(0.06, 0.28));
  float occ3 = sdBox(p, vec2(0.26, 0.21), vec2(0.16, 0.06));
  float occ = min(min(occ1, occ2), occ3);

  vec3 col = vec3(0.0);

  // draw light
  if (lightDisc < 0.0) {
    col = vec3(1.0);
  }
  // occluders paint over light
  if (occ < 0.0) {
    col = vec3(0.0);
  }

  gl_FragColor = vec4(col, 1.0);
}`;

// ---- Pass 2: god rays ----
const RAYS_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform vec2 lightPos;
uniform float time;

float rand(vec2 co) {
  return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec2 dir = vUv - lightPos;

  float ray = 0.0;

  for (int i = 0; i < 40; i++) {
    float t = float(i) * 0.014;
    vec2 uv = vUv - dir * t;
    float s = length(texture2D(tDiffuse, uv).rgb);
    ray += s * 0.02;
  }

  float d = length(vUv - lightPos);
  ray *= exp(-d * 6.0);

  ray = pow(ray, 0.6);

  ray *= 0.8 + rand(vUv + time) * 0.4;

  vec3 grad = mix(
    vec3(0.3, 0.65, 1.0),
    vec3(0.9, 0.5, 0.9),
    vUv.y
  );

  vec3 scene = texture2D(tDiffuse, vUv).rgb;
  vec3 color = scene + grad * ray;

  gl_FragColor = vec4(color, 1.0);
}`;

const sceneProg = link(VERT, SCENE_FRAG);
const raysProg  = link(VERT, RAYS_FRAG);

// ---- framebuffer texture ----
function makeFBO(w, h) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fb, tex };
}

let W = canvas.width = window.innerWidth;
let H = canvas.height = window.innerHeight;
let fbo = makeFBO(W, H);

window.addEventListener('resize', () => {
  W = canvas.width = window.innerWidth;
  H = canvas.height = window.innerHeight;
  fbo = makeFBO(W, H);
});

function drawQuad(prog) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  const loc = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

let t0 = performance.now();

function frame() {
  requestAnimationFrame(frame);
  const time = (performance.now() - t0) / 1000;

  const lx = 0.5 + Math.sin(time * 0.25) * 0.12;
  const ly = 0.72 + Math.cos(time * 0.18) * 0.06;
  const aspect = W / H;

  // Pass 1: scene → FBO
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.fb);
  gl.viewport(0, 0, W, H);
  gl.useProgram(sceneProg);
  gl.uniform1f(gl.getUniformLocation(sceneProg, 'time'), time);
  gl.uniform1f(gl.getUniformLocation(sceneProg, 'aspect'), aspect);
  drawQuad(sceneProg);

  // Pass 2: god rays → screen
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, W, H);
  gl.useProgram(raysProg);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, fbo.tex);
  gl.uniform1i(gl.getUniformLocation(raysProg, 'tDiffuse'), 0);
  gl.uniform2f(gl.getUniformLocation(raysProg, 'lightPos'), lx, ly);
  gl.uniform1f(gl.getUniformLocation(raysProg, 'time'), time);
  drawQuad(raysProg);
}

frame();
