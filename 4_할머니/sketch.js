// 요만큼 — 할머니 손대중 번역기 · 프로토타입 v0.5 (메모지 버전)
// p5.js 1.11 + ml5.js 1.2 handPose
// 할머니와 나의 손 크기를 각각 재고, 할머니의 손대중을 '실제 크기'로 기억했다가
// 내 손 크기에 맞춰 같은 양을 뜨도록 안내한다.

/* ================= 레시피 =================
   [재료|양] 으로 쓴 부분이 정리 화면에서 누를 수 있는 손대중이 된다.
   color: 메모지 색 (yellow, pink, mint, sky, peach)
   memo: 할머니 손글씨 사진을 쓰려면 'images/galbijjim-memo.png' 처럼 경로를 넣는다. 비워 두면 손글씨체로 그린다. */
const RECIPES = [
  { id: 'galbijjim', name: '갈비찜', color: 'yellow', memo: '', steps: [
    '소갈비는 찬물에 담가 핏물을 뺀다.',
    '끓는 물에 한 번 데쳐 건진다.',
    '[간장|듬뿍], [설탕|조금], [다진 마늘|요만큼], [배즙|넉넉히] 섞어 양념장을 만든다.',
    '갈비에 양념장을 붓고 뚜껑을 덮어 약불에서 오래 끓인다.',
    '무, 당근, 밤, 대추를 넣고 국물이 자작해질 때까지 졸인다.',
    '[참기름|한 바퀴] 두르고 [후추|한 꼬집] 뿌려 마무리한다.'
  ] },
  { id: 'japchae', name: '잡채', color: 'pink', memo: '', steps: [
    '당면은 미지근한 물에 불린다.',
    '시금치는 데쳐서 [소금|한 꼬집], [참기름|반 바퀴] 둘러 무친다.',
    '소고기는 [간장|조금], [설탕|조금], [다진 마늘|요만큼] 넣고 재운다.',
    '양파, 당근, 표고버섯을 채 썰어 따로 볶는다.',
    '당면을 삶아 건지고 [간장|듬뿍], [설탕|조금] 넣고 볶는다.',
    '모두 섞고 [참기름|두 바퀴] 두른 뒤 [깨|살짝] 뿌린다.'
  ] },
  { id: 'kimchimandu', name: '김치만두', color: 'mint', memo: '', steps: [
    '김치는 잘게 다져 물기를 꼭 짠다.',
    '두부는 으깨서 물기를 빼고, 숙주는 데쳐서 다진다.',
    '돼지고기에 김치, 두부, 숙주, 당면을 넣는다.',
    '[다진 마늘|요만큼], [소금|한 꼬집], [참기름|한 바퀴], [후추|살짝] 넣고 치댄다.',
    '만두피에 [만두소|요만큼]씩 올려 반으로 접고 끝을 붙인다.',
    '김이 오른 찜기에 쪄 낸다.'
  ] }
];
const EXPR = ['요만큼', '한 꼬집', '조금', '살짝', '듬뿍', '넉넉히', '한 줌', '반 바퀴', '한 바퀴', '두 바퀴'];
const EXPR_HEAR = [['요만큼', '요만큼'], ['이만큼', '요만큼'], ['꼬집', '한 꼬집'], ['조금', '조금'], ['쪼금', '조금'],
  ['살짝', '살짝'], ['듬뿍', '듬뿍'], ['넉넉', '넉넉히'], ['한 줌', '한 줌'], ['한줌', '한 줌'],
  ['반 바퀴', '반 바퀴'], ['한 바퀴', '한 바퀴'], ['두 바퀴', '두 바퀴']];
const TYPE = { pinch: '집기', cup: '움큼', pool: '붓기', shake: '뿌리기', swirl: '두르기' };
const TYPE_DESC = { pinch: '엄지와 검지로', cup: '손을 오므려 쥐듯', pool: '손바닥에 액체를 담아', shake: '손목을 흔들어', swirl: '손을 빙빙 돌려' };
const LIQUID = ['간장', '배즙', '물', '식초', '액젓', '물엿', '맛술', '국간장', '매실액'];
const WHO = { grandma: '할머니', me: '나' };
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20]];
const KEY = 'yomankeum-v2';
const TOKEN = /\[([^|\]]+)\|([^\]]+)\]/g;

function tokensOf(r) {
  const out = [];
  r.steps.forEach((st, i) => { let j = 0; for (const m of st.matchAll(TOKEN)) out.push({ slot: `${r.id}:${i}:${j++}`, ing: m[1], amt: m[2] }); });
  return out;
}
// 양 표현과 재료로 동작을 먼저 골라 둔다 (바꿀 수 있음)
function guessType(ing, amt) {
  if (amt.includes('바퀴')) return 'swirl';
  if (LIQUID.includes(ing)) return 'pool';
  if (['듬뿍', '넉넉히', '한 줌'].includes(amt)) return 'cup';
  if (amt === '살짝' && ['소금', '후추', '깨', '설탕', '고춧가루'].includes(ing)) return 'shake';
  return 'pinch';
}

/* ================= 상태와 저장 ================= */
let db = loadDB();
let video = null, handPose = null, hands = [], facing = 'environment';
let mode = null;
let curWho = 'grandma', lenCm = 17, measureThen = null;
let curRecipe = RECIPES[0], curSlot = '', curIng = '', curAmt = '';
let pick = { type: 'pinch', expr: EXPR[0] };
let hist = [], ema = {}, particles = [], okSince = 0, finished = false;
let sr = null, voiceOn = false, voiceHit = null, lastMsg = '';
let lastM = null, lastSeen = 0, shot = false, camStart = 0;
let pg = null, manualCm = null, dragY = null;

function loadDB() {
  const empty = { people: { grandma: null, me: null }, records: [], role: 'grandma' };
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && d.people && Array.isArray(d.records)) { d.role = d.role === 'me' ? 'me' : 'grandma'; return d; }
    const old = JSON.parse(localStorage.getItem('yomankeum-v1'));   // 예전 버전에서 잰 손 크기는 가져온다
    if (old && old.people) empty.people = old.people;
  } catch (e) { /* 저장소를 못 쓰면 새로 시작 */ }
  return empty;
}
function storeDB() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* 무시 */ } }
function takeShot() { const s = shot; shot = false; return s; }

/* ================= p5 ================= */
function preload() { handPose = ml5.handPose({ maxHands: 1 }); }

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.id('stage');
  // 화면을 톡: 바로 저장 / 위아래로 밀기: 붓기 원 크기 직접 맞추기
  c.elt.addEventListener('pointerdown', e => { if (mode && !finished && video) { shot = true; dragY = e.clientY; } });
  c.elt.addEventListener('pointermove', e => {
    if (dragY == null || !mode || mode.type !== 'pool' || finished) return;
    const dy = dragY - e.clientY;
    if (Math.abs(dy) > 6) { shot = false; manualCm = constrain((manualCm ?? (ema.pool || 3)) + dy * 0.02, 0.5, 12); dragY = e.clientY; }
  });
  c.elt.addEventListener('pointerup', () => { dragY = null; });
  pixelDensity(1);
  bindUI();
  go('home');
}
function windowResized() { resizeCanvas(windowWidth, windowHeight); }

function draw() {
  clear();
  if (!video || !mode) return;
  const v = view();
  if (!v) { camWait(); return; }
  push();
  if (facing === 'user') { translate(width, 0); scale(-1, 1); }
  image(video, v.ox, v.oy, v.vw * v.s, v.vh * v.s);
  pop();
  noStroke(); fill(30, 24, 20, 60); rect(0, 0, width, height);
  if (!finished) {
    // 인식이 잠깐 끊겨도(0.4초까지) 직전 손을 그대로 쓴다
    const h = hands[0];
    let m = h ? measureHand(h) : null;
    if (m) { lastM = m; lastSeen = millis(); }
    else if (lastM && millis() - lastSeen < 400) m = lastM;
    else { lastM = null; hist = []; }
    if (mode.kind === 'calib') stepCalib(m, v);
    else if (mode.kind === 'record') stepRecord(m, v);
    else stepFollow(m, v);
  }
  drawParticles();
}

/* ================= 카메라 ================= */
function startCam() {
  stopVideo();
  camStart = millis();
  if (!window.isSecureContext || !navigator.mediaDevices) {
    msg('카메라를 켤 수 없어요', '주소가 https:// 로 시작해야 해요. 포트 전달 주소로 열어 주세요');
    return;
  }
  msg('카메라를 켜는 중', '카메라 권한을 물어보면 허용을 눌러 주세요');
  video = createCapture({ video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }, () => {
    handPose.detectStart(video, r => { hands = r; });
  });
  video.elt.setAttribute('playsinline', '');
  video.elt.muted = true;
  video.hide();
}
function camWait() {
  if (video && millis() - camStart > 5000) msg('카메라가 켜지지 않아요', '설정 → 앱 → Safari → 카메라를 허용으로 바꾸고 새로고침해 주세요');
}
function stopVideo() {
  if (!video) return;
  try { handPose.detectStop(); } catch (e) { /* 무시 */ }
  const s = video.elt.srcObject;
  if (s) s.getTracks().forEach(t => t.stop());
  video.remove();
  video = null; hands = [];
}
function view() {
  const vw = video.elt.videoWidth, vh = video.elt.videoHeight;
  if (!vw || !vh) return null;
  const s = Math.max(width / vw, height / vh);
  return { vw, vh, s, ox: (width - vw * s) / 2, oy: (height - vh * s) / 2 };
}
function toScreen(p, v) {
  let x = v.ox + p.x * v.s;
  const y = v.oy + p.y * v.s;
  if (facing === 'user') x = width - x;
  return { x, y };
}

/* ================= 손 측정 ================= */
const dd = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const round1 = x => Math.round(x * 10) / 10;

// 모든 길이는 손바닥 길이(손목~가운데 손가락 뿌리)에 대한 비율로 잰다.
// 그래서 휴대폰과 손 사이 거리가 달라져도 같은 값이 나온다.
function measureHand(h) {
  const k = h.keypoints;
  if (!k || k.length < 21) return null;
  const palm = dd(k[0], k[9]);
  if (palm < 12) return null;
  const c = { x: (k[0].x + k[5].x + k[17].x) / 3, y: (k[0].y + k[5].y + k[17].y) / 3 };
  const center = { x: (k[0].x + k[5].x + k[9].x + k[17].x) / 4, y: (k[0].y + k[5].y + k[9].y + k[17].y) / 4 };
  return {
    k, palm, center,
    handLen: dd(k[0], k[12]),
    gap: dd(k[4], k[8]) / palm,
    curl: [8, 12, 16, 20].reduce((a, i) => a + dd(k[i], c), 0) / 4 / palm,
    open: [8, 12, 16, 20].filter(i => dd(k[i], k[0]) > 1.4 * palm).length >= 3,
    mid: { x: (k[4].x + k[8].x) / 2, y: (k[4].y + k[8].y) / 2 }
  };
}
function sm(key, val, a = 0.35) {
  ema[key] = ema[key] == null ? val : ema[key] + (val - ema[key]) * a;
  return ema[key];
}
// 값이 tol 안에서 need(ms) 동안 유지되면 1 (진행률 0~1)
function steady(val, tol, need) {
  const t = millis();
  hist.push({ t, val });
  while (hist.length > 2 && t - hist[1].t >= need) hist.shift();
  const vals = hist.map(o => o.val);
  if (Math.max(...vals) - Math.min(...vals) > tol) { hist = [{ t, val }]; return 0; }
  return Math.min(1, (t - hist[0].t) / need);
}
function normPose(m) {
  const w = m.k[0];
  return m.k.map(p => [Math.round((p.x - w.x) / m.palm * 100) / 100, Math.round((p.y - w.y) / m.palm * 100) / 100]);
}

// 손바닥에 담긴 액체 웅덩이의 지름(cm)
// 손바닥 가장자리 피부색을 기준으로, 손바닥 가운데에서 피부색과 다른 부분(간장, 참기름 등)을 이어서 칠하고
// 그 넓이를 같은 넓이의 원 지름으로 바꾼다.
function measurePool(m, palmCm) {
  const vw = video.elt.videoWidth, vh = video.elt.videoHeight;
  const W = 160, H = Math.round(W * vh / vw);
  if (!pg || pg.width !== W || pg.height !== H) { pg = createGraphics(W, H); pg.pixelDensity(1); }
  pg.image(video, 0, 0, W, H);
  pg.loadPixels();
  const px = pg.pixels, f = W / vw, k = m.k;
  const c = { x: m.center.x * f, y: m.center.y * f };
  const R = m.palm * 0.62 * f;
  const get = (x, y) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return null;
    const i = (y * W + x) * 4;
    return [px[i], px[i + 1], px[i + 2]];
  };
  const samples = [];
  for (const j of [0, 5, 9, 13, 17]) {
    for (const t of [0.8, 0.9]) {
      const s = get(c.x + (k[j].x * f - c.x) * t, c.y + (k[j].y * f - c.y) * t);
      if (s) samples.push(s);
    }
  }
  if (samples.length < 5) return null;
  const med = ch => samples.map(s => s[ch]).sort((a, b) => a - b)[samples.length >> 1];
  const skin = [med(0), med(1), med(2)];
  const isLiq = (x, y) => {
    const s = get(x, y); if (!s) return false;
    return Math.hypot(s[0] - skin[0], s[1] - skin[1], s[2] - skin[2]) > 42;
  };
  let seed = null;
  for (const [dx, dy] of [[0, 0], [R * 0.15, 0], [-R * 0.15, 0], [0, R * 0.15], [0, -R * 0.15]]) {
    if (isLiq(c.x + dx, c.y + dy)) { seed = [Math.round(c.x + dx), Math.round(c.y + dy)]; break; }
  }
  if (!seed) return { cm: 0 };
  const seen = new Uint8Array(W * H), stack = [seed];
  let area = 0, sx = 0, sy = 0;
  while (stack.length) {
    const [x, y] = stack.pop();
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const id = y * W + x;
    if (seen[id]) continue;
    seen[id] = 1;
    if ((x - c.x) * (x - c.x) + (y - c.y) * (y - c.y) > R * R || !isLiq(x, y)) continue;
    area++; sx += x; sy += y;
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  if (area < 4) return { cm: 0 };
  const dPx = 2 * Math.sqrt(area / Math.PI) / f;
  return { cm: dPx / m.palm * palmCm, at: { x: sx / area / f, y: sy / area / f }, dPx };
}

// 손목 흔들기 횟수
function makeShaker() {
  return {
    count: 0, half: 0, ext: null, dir: 0, amp: 0, palmSum: 0, n: 0,
    update(x, palm, m, v) {
      this.palmSum += palm; this.n++;
      if (this.ext == null) { this.ext = x; return; }
      const thr = 0.3 * palm;
      if (this.dir === 0) {
        if (Math.abs(x - this.ext) > thr) { this.dir = Math.sign(x - this.ext); this.ext = x; }
        return;
      }
      if ((x - this.ext) * this.dir > 0) { this.ext = x; return; }
      if (Math.abs(x - this.ext) > thr) {
        this.amp = Math.max(this.amp, Math.abs(x - this.ext));
        this.dir = -this.dir; this.ext = x; this.half++;
        const c = Math.floor(this.half / 2);
        if (c !== this.count) { this.count = c; sprinkle(toScreen(m.k[8], v), 14); buzz(20); }
      }
    },
    value() { return this.count; }
  };
}
// 손을 빙빙 돌린 바퀴 수
// 최근 1.5초 손 위치의 평균을 중심으로 보고, 그 중심을 도는 각도를 계속 더한다.
// 손이 중심에서 손바닥 길이의 1/4 이상 떨어져 있을 때만 세서, 손떨림은 바퀴로 치지 않는다.
function makeSwirler() {
  return {
    pts: [], sum: 0, lastA: null, lastR: 0, laps: 0, shown: 0,
    update(p, palm, v) {
      const t = millis();
      this.pts.push({ x: p.x, y: p.y, t });
      while (this.pts.length > 2 && t - this.pts[0].t > 1500) this.pts.shift();
      const cx = this.pts.reduce((a, q) => a + q.x, 0) / this.pts.length;
      const cy = this.pts.reduce((a, q) => a + q.y, 0) / this.pts.length;
      const r = Math.hypot(p.x - cx, p.y - cy), a = Math.atan2(p.y - cy, p.x - cx);
      if (this.lastA != null && r > 0.25 * palm && this.lastR > 0.25 * palm) {
        let d = a - this.lastA;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        if (Math.abs(d) < 1.2) this.sum += d;
      }
      this.lastA = a; this.lastR = r;
      this.laps = Math.abs(this.sum) / (2 * Math.PI);
      const half = Math.floor(this.laps * 2);
      if (half > this.shown) { this.shown = half; sprinkle(toScreen(p, v), 10); buzz(15); }
    },
    value() { return this.laps; }
  };
}
// 최근 ms 동안 손이 거의 안 움직였는지
function idleFor(track, palm, ms) {
  const t = millis();
  const recent = track.filter(q => t - q.t <= ms);
  if (recent.length < 3 || t - recent[0].t < ms * 0.8) return false;
  const xs = recent.map(q => q.x), ys = recent.map(q => q.y);
  return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < 0.18 * palm;
}

/* ================= 동작별 값 ================= */
const MOTION = ['shake', 'swirl'];
function valText(r) {
  const v = r.v;
  if (r.type === 'pinch') return `엄지와 검지 사이 ${v}cm`;
  if (r.type === 'cup') return `손 모은 정도 ${cupScore(v)}`;
  if (r.type === 'pool') return `손바닥 웅덩이 지름 ${v}cm`;
  if (r.type === 'shake') return `${v}번 흔들기`;
  return `${v}바퀴 두르기`;
}
function cupScore(curl) { return Math.round(constrain(map(curl, 1.9, 0.8, 0, 100), 0, 100)); }
// 정지 동작의 현재 값 (cm 또는 비율)
function staticValue(type, m, palmCm) {
  if (type === 'pinch') return { val: sm('pinch', m.gap * palmCm), tol: 0.5 };
  if (type === 'cup') return { val: sm('cup', m.curl), tol: 0.12 };
  if (manualCm != null) return { val: manualCm, tol: 0.5, manual: true };
  const p = measurePool(m, palmCm);
  if (!p) return null;
  return { val: sm('pool', p.cm, 0.25), tol: 0.5, at: p.at };
}

/* ================= 1. 손 크기 재기 ================= */
function stepCalib(m, v) {
  if (!m) { takeShot(); msg('손을 쫙 펴서 보여 주세요', '손바닥이 카메라를 보게 해 주세요'); return; }
  drawHand(m.k, v, color(255, 250, 240), 4);
  const forced = takeShot();
  if (!m.open && !forced) { hist = []; msg('손가락을 쫙 펴 주세요', '화면을 톡 누르면 바로 저장돼요'); return; }
  const ratio = sm('ratio', m.palm / m.handLen);
  const p = forced ? 1 : steady(ratio, 0.08, 1200);
  const w = toScreen(m.k[0], v);
  ring(w.x, w.y, 46, p);
  msg('그대로 잠깐만요', `손 모양을 재고 있어요 ${Math.round(p * 100)}% · 톡 누르면 바로 저장`);
  if (p >= 1) {
    const palmCm = round1(ratio * mode.lenCm);
    db.people[mode.who] = { lenCm: mode.lenCm, ratio: Math.round(ratio * 1000) / 1000, palmCm, at: Date.now() };
    storeDB(); buzz();
    finish(`${WHO[mode.who]} 손을 기억했어요`, `손 길이 ${mode.lenCm}cm · 손바닥 ${palmCm}cm`);
  }
}

/* ================= 2. 할머니 손대중 남기기 ================= */
function stepRecord(m, v) {
  const g = db.people.grandma;
  const heard = takeVoice();
  if (heard) mode.expr = heard;
  const title = `${mode.ing} ${mode.expr}`;
  if (MOTION.includes(mode.type)) { recordMotion(m, v, g, title); return; }
  if (!m) { takeShot(); msg(title, '평소처럼 손으로 양을 보여 주세요'); return; }
  drawHand(m.k, v, color(255, 250, 240), 3);
  const s = staticValue(mode.type, m, g.palmCm);
  if (!s) { msg(title, '손바닥이 화면 가운데 오게 해 주세요'); return; }
  drawStatic(mode.type, m, v, s.val, g.palmCm, null, s);
  let label;
  if (mode.type === 'pinch') label = `엄지와 검지 사이 ${s.val.toFixed(1)}cm`;
  else if (mode.type === 'cup') label = `손 모은 정도 ${cupScore(s.val)}`;
  else label = s.val > 0.3 ? `웅덩이 지름 ${s.val.toFixed(1)}cm${s.manual ? ' (직접 맞춤)' : ''}` : '액체가 안 보여요 · 위아래로 밀어 원 크기를 맞출 수 있어요';
  if (mode.type === 'pool' && s.val <= 0.3) { hist = []; takeShot(); msg(title, label); return; }
  if (heard || takeShot()) { captureRecord(m, s.val); return; }
  const p = steady(s.val, s.tol, 1200);
  const w = toScreen(m.k[0], v);
  ring(w.x, w.y, 40, p);
  msg(p > 0.15 ? '그대로 잠깐만요' : title, `${label} · 톡 누르면 바로 저장`);
  if (p >= 1) captureRecord(m, s.val);
}
// 흔들기·두르기: 3초 뒤 시작, 손을 멈추면 끝
function recordMotion(m, v, g, title) {
  if (m) drawHand(m.k, v, color(255, 250, 240), 3);
  if (!mode.phase) { mode.phase = 'wait'; mode.t0 = millis(); }
  const verb = mode.type === 'swirl' ? '평소처럼 손을 돌려 둘러 주세요' : '평소처럼 손목을 흔들어 뿌려 주세요';
  if (mode.phase === 'wait') {
    if (!m) { mode.t0 = millis(); msg(title, '손을 화면에 보여 주세요'); return; }
    const left = 3 - Math.floor((millis() - mode.t0) / 1000);
    msg(left > 0 ? String(left) : '시작!', verb);
    if (left <= 0) { mode.phase = 'rec'; mode.t0 = millis(); mode.mv = mode.type === 'swirl' ? makeSwirler() : makeShaker(); mode.track = []; }
    return;
  }
  const t = millis() - mode.t0;
  if (m) {
    const p = mode.type === 'swirl' ? m.center : m.k[8];
    mode.mv.update(mode.type === 'swirl' ? p : p.x, m.palm, mode.type === 'swirl' ? v : m, v);
    mode.track.push({ x: m.center.x, y: m.center.y, t: millis() });
    if (mode.type === 'swirl') drawTrail(mode.mv.pts, v);
  }
  const val = mode.mv.value();
  const shown = mode.type === 'swirl' ? `${(Math.floor(val * 2) / 2).toFixed(1)}바퀴` : `${val}번`;
  msg(shown, '다 하셨으면 손을 잠깐 멈춰 주세요');
  const enough = mode.type === 'swirl' ? val >= 0.4 : val >= 1;
  const stopped = m && t > 1500 && idleFor(mode.track, m.palm, 1000);
  if ((enough && stopped) || t > 12000 || takeShot()) {
    if (!enough) { mode.phase = 'wait'; mode.t0 = millis(); toast('움직임이 안 보였어요. 다시 해 볼게요'); return; }
    const out = mode.type === 'swirl' ? Math.max(0.5, Math.round(val * 2) / 2) : val;
    captureRecord(m, out);
  }
}
function captureRecord(m, val) {
  const g = db.people.grandma;
  const rec = {
    id: Date.now().toString(36), recipe: mode.recipe, slot: mode.slot, ing: mode.ing, expr: mode.expr, type: mode.type,
    v: mode.type === 'cup' ? Math.round(val * 100) / 100 : MOTION.includes(mode.type) ? val : round1(val),
    at: Date.now(), lenCm: g.lenCm, palmCm: g.palmCm, facing, pose: m ? normPose(m) : null
  };
  db.records.unshift(rec);
  storeDB(); buzz();
  finish(`${rec.ing} ${rec.expr}`, `${valText(rec)}(으)로 기억했어요`);
}

/* ================= 3. 내 손으로 따라 하기 ================= */
function stepFollow(m, v) {
  const me = db.people.me, rec = mode.rec;
  const flip = rec.facing !== facing;
  // 할머니 손을 실제 크기 비율 그대로 내 손 위에 반투명하게 겹친다
  if (rec.pose) {
    if (m) drawGhost(rec.pose, m.k[0], m.palm * (rec.palmCm / me.palmCm), v, flip);
    else drawGhost(rec.pose, { x: v.vw / 2, y: v.vh * 0.72 }, v.vh * 0.14, v, flip);
  }
  const title = `${rec.ing} ${rec.expr}`;
  if (MOTION.includes(rec.type)) { followMotion(m, v, rec, title); return; }
  if (!m) { okSince = 0; msg(title, '할머니 손 위에 내 손을 겹쳐 보세요'); return; }
  drawHand(m.k, v, color(255, 196, 150), 4);
  const s = staticValue(rec.type, m, me.palmCm);
  if (!s) { okSince = 0; msg(title, '손바닥이 화면 가운데 오게 해 주세요'); return; }
  const target = rec.v;
  let tol, say, hint;
  const diff = s.val - target;
  if (rec.type === 'pinch') {
    tol = Math.max(0.3, target * 0.15);
    say = diff > tol ? '조금 좁게' : diff < -tol ? '조금 더 벌려' : '그래, 요만큼!';
    hint = `할머니 ${target}cm · 지금 ${s.val.toFixed(1)}cm`;
  } else if (rec.type === 'cup') {
    tol = 0.1;
    say = diff > tol ? '손을 더 오므려 봐' : diff < -tol ? '조금만 펴 봐' : '그래, 그렇게 쥐는 거야';
    hint = cupHint(rec, me);
  } else {
    tol = Math.max(0.4, target * 0.15);
    say = s.val <= 0.3 ? '손바닥에 조금 부어 봐' : diff > tol ? '조금 많아, 덜어 내' : diff < -tol ? '조금 더 부어' : '그래, 그만큼!';
    hint = `할머니 웅덩이 ${target}cm · 지금 ${s.val > 0.3 ? s.val.toFixed(1) : '0'}cm`;
  }
  drawStatic(rec.type, m, v, s.val, me.palmCm, target, s);
  if (Math.abs(diff) <= tol && !(rec.type === 'pool' && s.val <= 0.3)) {
    if (!okSince) okSince = millis();
    const p = (millis() - okSince) / 1000;
    const w = toScreen(m.k[0], v);
    ring(w.x, w.y, 40, Math.min(1, p));
    if (p >= 1) { success(rec); return; }
  } else okSince = 0;
  msg(say, hint);
}
function followMotion(m, v, rec, title) {
  if (!mode.mv) { mode.mv = rec.type === 'swirl' ? makeSwirler() : makeShaker(); }
  const unit = rec.type === 'swirl' ? '바퀴' : '번';
  if (!m) { msg(title, `할머니처럼 ${rec.v}${unit} ${rec.type === 'swirl' ? '둘러' : '흔들어'} 보세요`); return; }
  drawHand(m.k, v, color(255, 196, 150), 4);
  if (rec.type === 'swirl') { mode.mv.update(m.center, m.palm, v); drawTrail(mode.mv.pts, v); }
  else mode.mv.update(m.k[8].x, m.palm, m, v);
  const n = mode.mv.value();
  const c = toScreen(m.center, v);
  ring(c.x, c.y, 60, Math.min(1, n / rec.v));
  const shown = rec.type === 'swirl' ? (Math.floor(n * 2) / 2).toFixed(1) : n;
  if (n >= rec.v - (rec.type === 'swirl' ? 0.2 : 0)) {
    if (!okSince) okSince = millis();
    msg('그만!', `${shown} / ${rec.v}${unit}`);
    if (millis() - okSince > 600) success(rec);
    return;
  }
  msg(`${shown} / ${rec.v}${unit}`, n === 0 ? (rec.type === 'swirl' ? '손을 빙빙 돌려 둘러 보세요' : '손목을 흔들어 뿌려 보세요') : '조금 더');
}
// 손바닥에 쥐는 양은 손 길이의 세제곱에 비례한다고 보고 환산
function cupHint(rec, me) {
  const f = Math.pow(rec.lenCm / me.lenCm, 3);
  if (Math.abs(f - 1) < 0.08) return '할머니와 손 크기가 거의 같아요';
  return `할머니 한 움큼 = 내 손으로 약 ${f.toFixed(1)}번`;
}
function success(rec) {
  buzz([40, 60, 40]);
  sprinkle({ x: width / 2, y: height / 2 }, 40);
  let sub = `${rec.ing} ${rec.expr}`;
  if (rec.type === 'cup') sub += ` · ${cupHint(rec, db.people.me)}`;
  finish('그래, 요만큼이면 돼', sub);
}

/* ================= 그리기 ================= */
function drawHand(k, v, col, w) {
  const pts = k.map(p => toScreen(p, v));
  stroke(col); strokeWeight(w); noFill();
  for (const [a, b] of BONES) line(pts[a].x, pts[a].y, pts[b].x, pts[b].y);
  noStroke(); fill(col);
  for (const p of pts) circle(p.x, p.y, w * 2.2);
}
function drawGhost(pose, wrist, px, v, flip) {
  const pts = pose.map(([x, y]) => toScreen({ x: wrist.x + (flip ? -x : x) * px, y: wrist.y + y * px }, v));
  strokeCap(ROUND);
  stroke(255, 250, 240, 70); strokeWeight(Math.max(14, px * v.s * 0.32));
  for (const [a, b] of BONES) line(pts[a].x, pts[a].y, pts[b].x, pts[b].y);
  stroke(255, 250, 240, 170); strokeWeight(2);
  for (const [a, b] of BONES) line(pts[a].x, pts[a].y, pts[b].x, pts[b].y);
}
// 정지 동작 표시: 집기 = 손가락 사이 원, 붓기 = 손바닥 웅덩이 원, 움큼 = 물결
function drawStatic(type, m, v, val, palmCm, target, s) {
  const pxPerCm = m.palm / palmCm * v.s;
  if (type === 'pinch') {
    const c = toScreen(m.mid, v);
    if (target != null) dashed(c.x, c.y, target * pxPerCm, color(255, 250, 240));
    noStroke(); fill(214, 84, 56, 150); circle(c.x, c.y, val * pxPerCm);
  } else if (type === 'pool') {
    const c = toScreen(s.at || m.center, v);
    const tc = toScreen(m.center, v);
    if (target != null) dashed(tc.x, tc.y, target * pxPerCm, color(255, 250, 240));
    if (val > 0.3) { noStroke(); fill(214, 84, 56, 110); circle(c.x, c.y, val * pxPerCm); stroke(255, 196, 150); strokeWeight(3); noFill(); circle(c.x, c.y, val * pxPerCm); }
  } else {
    const a = target != null ? Math.abs(val - target) / 0.5 : 0.2;
    const amp = 6 + constrain(a, 0, 1) * 60, y0 = height * 0.7;
    noFill(); stroke(255, 196, 150); strokeWeight(5);
    beginShape();
    for (let x = 0; x <= width; x += 12) vertex(x, y0 + Math.sin(x * 0.025 + frameCount * 0.12) * amp);
    endShape();
  }
}
function dashed(x, y, d, col) {
  noFill(); stroke(col); strokeWeight(3);
  drawingContext.setLineDash([10, 8]); circle(x, y, d); drawingContext.setLineDash([]);
}
function drawTrail(pts, v) {
  noFill(); stroke(255, 196, 150, 200); strokeWeight(4);
  beginShape();
  for (const q of pts) { const s = toScreen(q, v); vertex(s.x, s.y); }
  endShape();
}
function ring(x, y, r, p) {
  noFill(); strokeWeight(8);
  stroke(255, 250, 240, 90); circle(x, y, r * 2);
  if (p > 0) { stroke(214, 84, 56); arc(x, y, r * 2, r * 2, -HALF_PI, -HALF_PI + TWO_PI * p); }
}
function sprinkle(pt, n) {
  for (let i = 0; i < n; i++) particles.push({ x: pt.x + random(-14, 14), y: pt.y, vx: random(-2.5, 2.5), vy: random(-3, 1), life: 70, r: random(4, 9) });
}
function drawParticles() {
  noStroke();
  for (const p of particles) {
    p.vy += 0.25; p.x += p.vx; p.y += p.vy; p.life--;
    fill(214, 84, 56, constrain(p.life * 4, 0, 255));
    circle(p.x, p.y, p.r);
  }
  particles = particles.filter(p => p.life > 0 && p.y < height + 20);
}

/* ================= 말로 찍기 ================= */
function toggleVoice() {
  if (voiceOn) { stopVoice(); return; }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('이 브라우저는 음성 인식을 못 해요. 손을 멈추면 자동으로 찍혀요'); return; }
  sr = new SR();
  sr.lang = 'ko-KR'; sr.continuous = true; sr.interimResults = true;
  sr.onresult = e => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      for (const [w, ex] of EXPR_HEAR) if (t.includes(w)) voiceHit = ex;
    }
  };
  sr.onend = () => { if (voiceOn) { try { sr.start(); } catch (e) { /* 무시 */ } } };
  sr.onerror = e => { if (e.error === 'not-allowed') { stopVoice(); toast('마이크를 쓸 수 없어요'); } };
  try { sr.start(); voiceOn = true; toast('“요만큼”, “조금”처럼 말하면 그 순간을 찍어요'); }
  catch (e) { toast('음성 인식을 시작하지 못했어요'); }
  updVoiceBtn();
}
function stopVoice() {
  voiceOn = false; voiceHit = null;
  try { if (sr) sr.stop(); } catch (e) { /* 무시 */ }
  updVoiceBtn();
}
function takeVoice() { const h = voiceHit; voiceHit = null; return h; }
function updVoiceBtn() {
  const b = $('cam-voice');
  b.classList.toggle('on', voiceOn);
  b.textContent = voiceOn ? '듣는 중' : '말로 찍기';
}

/* ================= 화면 ================= */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const latestRec = slot => db.records.find(r => r.slot === slot);
const recipeName = id => (RECIPES.find(r => r.id === id) || { name: '기타' }).name;
const SHEETS = ['recipe', 'pick', 'hands', 'measure', 'list', 'share'];

function go(name, opt = {}) {
  if (name !== 'cam') { stopVideo(); stopVoice(); mode = null; particles = []; }
  const sheet = SHEETS.includes(name);
  document.querySelectorAll('.screen').forEach(s => {
    // 정리된 종이는 메모 보드 위에 한 장 올려놓은 것처럼: 보드는 뒤에 그대로 둔다
    s.classList.toggle('on', s.id === name || (s.id === 'home' && sheet));
  });
  $('home').classList.toggle('under', sheet);
  const el = $(name);
  if (sheet) {
    el.style.transition = 'none';
    el.style.transform = opt.fromRect ? fromTransform(el, opt.fromRect, opt.rot || 0) : 'translateY(28px) rotate(0.6deg)';
    el.style.opacity = opt.fromRect ? '1' : '0';
    el.style.setProperty('--sheet', opt.color || 'var(--sheet-bg)');
    void el.offsetWidth;
    el.style.transition = '';
    el.style.transform = '';
    el.style.opacity = '';
    requestAnimationFrame(() => el.style.setProperty('--sheet', 'var(--sheet-bg)'));
    el.scrollTop = 0;
  }
  if (name === 'home') renderHome();
  if (name === 'recipe') renderRecipe();
  if (name === 'pick') renderPick();
  if (name === 'hands') renderHands();
  if (name === 'measure') { $('len-out').textContent = lenCm.toFixed(1); $('measure-title').textContent = `${WHO[curWho]} 손 길이`; }
  if (name === 'list') renderList();
}
// 메모지 자리에서 펼쳐지듯 커지게
function fromTransform(el, r, rot) {
  const b = el.getBoundingClientRect();
  const sx = r.width / b.width, sy = r.height / b.height;
  return `translate(${r.left - b.left}px, ${r.top - b.top}px) scale(${sx}, ${sy}) rotate(${rot}deg)`;
}
function openCam(m) {
  mode = m; finished = false; hist = []; ema = {}; okSince = 0; particles = [];
  lastM = null; shot = false; manualCm = null;
  $('cam-done').classList.add('hidden');
  $('cam-voice').classList.toggle('off', m.kind !== 'record');
  lastMsg = '';
  go('cam');
  startCam();
}
function msg(title, sub) {
  const key = title + '|' + sub;
  if (key === lastMsg) return;
  lastMsg = key;
  $('cam-title').textContent = title;
  $('cam-msg').textContent = sub;
}
function finish(title, sub) {
  finished = true;
  stopVoice();
  $('done-title').textContent = title;
  $('done-sub').textContent = sub;
  $('cam-done').classList.remove('hidden');
}
function toast(t) {
  const el = $('toast');
  el.textContent = t; el.classList.add('on');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('on'), 2600);
}
function buzz(p = 60) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* 무시 */ } }
function countDone(r) { const t = tokensOf(r); return { all: t.length, done: t.filter(x => latestRec(x.slot)).length }; }

/* 메모 보드: 색 메모지에 손글씨 */
const ROT = [-3, 2.2, -1.4, 2.8, -2.4];
function renderHome() {
  document.querySelectorAll('#role button').forEach(b => b.classList.toggle('sel', b.dataset.role === db.role));
  $('memos').innerHTML = RECIPES.map((r, i) => {
    const c = countDone(r);
    const lines = tokensOf(r).map(t => `<li>${esc(t.ing)} ${esc(t.amt)}</li>`).join('');
    const body = r.memo
      ? `<img class="memo-img" src="${esc(r.memo)}" alt="${esc(r.name)} 손글씨 메모">`
      : `<span class="memo-title">${esc(r.name)}</span><ul class="memo-lines">${lines}</ul>`;
    return `<button class="memo ${esc(r.color)}" style="--rot:${ROT[i % ROT.length]}deg" data-open="${i}" aria-label="${esc(r.name)} 메모 펼치기">
      ${body}<span class="memo-count">${c.done} / ${c.all}</span></button>`;
  }).join('');
}

/* 정리된 레시피: 부드러운 고딕체로 옮겨 적은 종이 */
function renderRecipe() {
  const r = curRecipe;
  $('recipe-title').textContent = r.name;
  $('recipe-role').textContent = db.role === 'grandma' ? '할머니가 기록하는 중' : '내가 따라 하는 중';
  $('recipe-cap').textContent = db.role === 'grandma'
    ? '밑줄 친 양을 누르고, 평소처럼 손으로 보여 주세요.'
    : '밑줄 친 양을 누르면 할머니 손대중을 내 손 크기에 맞춰 따라 해요.';
  const amtBtn = (slot, ing, amt) => {
    const rec = latestRec(slot);
    const cls = 'amt' + (rec ? ' recd' : '') + (db.role === 'me' && !rec ? ' empty' : '');
    return `<button class="${cls}" data-slot="${slot}" data-ing="${esc(ing)}" data-amt="${esc(amt)}">${esc(ing)} ${esc(amt)}</button>`;
  };
  $('amt-list').innerHTML = tokensOf(r).map(t => {
    const rec = latestRec(t.slot);
    const type = rec ? rec.type : guessType(t.ing, t.amt);
    return `<li>${amtBtn(t.slot, t.ing, t.amt)}<span class="how">${esc(TYPE[type])}</span><span class="state${rec ? ' on' : ''}">${rec ? esc(valText(rec)) : '기록 전'}</span></li>`;
  }).join('');
  $('step-list').innerHTML = r.steps.map((st, i) => {
    let j = 0, html = '', last = 0;
    for (const m of st.matchAll(TOKEN)) {
      html += esc(st.slice(last, m.index)) + amtBtn(`${r.id}:${i}:${j++}`, m[1], m[2]);
      last = m.index + m[0].length;
    }
    html += esc(st.slice(last));
    return `<li><span class="no">${i + 1}</span><p>${html}</p></li>`;
  }).join('');
}
function renderPick() {
  $('pick-title').textContent = `${curIng} ${curAmt}`;
  $('type-btns').innerHTML = Object.keys(TYPE).map(t =>
    `<button class="type${t === pick.type ? ' sel' : ''}" data-type="${t}"><b>${TYPE[t]}</b><span>${TYPE_DESC[t]}</span></button>`).join('');
  const list = EXPR.includes(curAmt) ? EXPR : [curAmt, ...EXPR];
  $('expr-chips').innerHTML = list.map(x => `<button class="chip${x === pick.expr ? ' sel' : ''}" data-v="${esc(x)}">${esc(x)}</button>`).join('');
  $('pick-tip').textContent = pick.type === 'pool' ? '손바닥을 오목하게 하고 간장 같은 액체를 조금 부은 채로 비춰요. 물처럼 투명한 액체는 잘 안 보여요.'
    : pick.type === 'swirl' ? '병을 든 손을 평소처럼 빙빙 돌려요. 다 돌렸으면 손을 잠깐 멈추면 끝나요.'
      : pick.type === 'shake' ? '평소처럼 손목을 흔들어 뿌려요. 다 뿌렸으면 손을 잠깐 멈추면 끝나요.'
        : '왼손으로 휴대폰을 들고, 오른손을 카메라에 비춰요.';
}
function renderHands() {
  $('hand-rows').innerHTML = ['grandma', 'me'].map(w => {
    const p = db.people[w];
    return `<div class="hand-row"><span><b>${WHO[w]}</b><span>${p ? `손 길이 ${p.lenCm}cm · 손바닥 ${p.palmCm}cm` : '아직 재지 않았어요'}</span></span>
      <button data-who="${w}">${p ? '다시 재기' : '재기'}</button></div>`;
  }).join('');
}
function toMeasure(who, then) {
  curWho = who;
  const p = db.people[who];
  lenCm = p ? p.lenCm : (who === 'grandma' ? 16.5 : 18);
  measureThen = then;
  go('measure');
}
function renderList() {
  const box = $('rec-list');
  if (!db.records.length) {
    box.innerHTML = '<p class="empty">아직 남긴 손대중이 없어요.<br>메모지를 펼쳐 할머니가 양을 하나씩 기록하거나,<br>‘기록 주고받기’로 가져오세요.</p>';
    return;
  }
  box.innerHTML = db.records.map(r => `
    <div class="rec" data-id="${esc(r.id)}">
      <button class="rec-main" data-act="open">
        <span class="rec-expr">${esc(r.ing)} ${esc(r.expr)}</span>
        <span class="rec-val">${esc(recipeName(r.recipe))} · ${esc(TYPE[r.type] || '')} · ${esc(valText(r))} · 할머니 손 ${esc(r.lenCm)}cm</span>
      </button>
      <button class="rec-del" data-act="del">지우기</button>
    </div>`).join('');
}

/* ================= 주고받기 ================= */
function cleanRecord(r) {
  if (!r || typeof r !== 'object' || !TYPE[r.type]) return null;
  const num = x => (typeof x === 'number' && isFinite(x) ? x : null);
  const out = {
    id: String(r.id || Date.now().toString(36)).slice(0, 20), recipe: String(r.recipe || '').slice(0, 30),
    slot: String(r.slot || '').slice(0, 60), ing: String(r.ing || '').slice(0, 20), expr: String(r.expr || '').slice(0, 12),
    type: r.type, v: num(r.v), at: num(r.at) || Date.now(), lenCm: num(r.lenCm), palmCm: num(r.palmCm),
    facing: r.facing === 'user' ? 'user' : 'environment',
    pose: Array.isArray(r.pose) && r.pose.length === 21 ? r.pose.map(p => [Number(p[0]) || 0, Number(p[1]) || 0]) : null
  };
  if (!out.lenCm || !out.palmCm || out.v == null) return null;
  return out;
}
function importText() {
  let data;
  try { data = JSON.parse($('share-text').value); } catch (e) { toast('기록을 읽지 못했어요. 전부 붙여 넣었는지 확인해 주세요'); return; }
  const list = Array.isArray(data && data.records) ? data.records : [];
  let added = 0;
  for (const raw of list) {
    const r = cleanRecord(raw);
    if (r && !db.records.some(x => x.id === r.id)) { db.records.push(r); added++; }
  }
  db.records.sort((a, b) => b.at - a.at);
  storeDB();
  toast(added ? `손대중 ${added}개를 가져왔어요` : '새로 가져올 기록이 없어요');
}

/* ================= 버튼 연결 ================= */
function bindUI() {
  document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => go(b.dataset.back)));

  $('role').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    db.role = b.dataset.role; storeDB(); renderHome();
    toast(db.role === 'grandma' ? '할머니가 손대중을 기록해요' : '내가 할머니 손대중을 따라 해요');
  };
  $('memos').onclick = e => {
    const b = e.target.closest('[data-open]'); if (!b) return;
    const i = +b.dataset.open;
    curRecipe = RECIPES[i];
    go('recipe', { fromRect: b.getBoundingClientRect(), rot: ROT[i % ROT.length], color: `var(--${curRecipe.color})` });
  };
  $('go-hands').onclick = () => go('hands');
  $('go-dict').onclick = () => go('list');
  $('go-share').onclick = () => { $('share-text').value = ''; go('share'); };

  // 정리된 레시피의 밑줄 친 양
  const onAmt = e => {
    const b = e.target.closest('button.amt'); if (!b) return;
    curSlot = b.dataset.slot; curIng = b.dataset.ing; curAmt = b.dataset.amt;
    const prev = latestRec(curSlot);
    if (db.role === 'grandma') {
      pick = prev ? { type: prev.type, expr: prev.expr } : { type: guessType(curIng, curAmt), expr: curAmt };
      if (!db.people.grandma) { toast('먼저 할머니 손 크기를 재 주세요'); toMeasure('grandma', 'pick'); return; }
      go('pick');
    } else {
      if (!prev) { toast('아직 할머니가 이 양을 기록하지 않았어요'); return; }
      if (!db.people.me) { toast('먼저 내 손 크기를 재 주세요'); toMeasure('me', 'recipe'); return; }
      openCam({ kind: 'follow', rec: prev, type: prev.type });
    }
  };
  $('amt-list').onclick = onAmt;
  $('step-list').onclick = onAmt;

  $('expr-chips').onclick = e => { const b = e.target.closest('.chip'); if (b) { pick.expr = b.dataset.v; renderPick(); } };
  $('type-btns').onclick = e => { const b = e.target.closest('.type'); if (b) { pick.type = b.dataset.type; renderPick(); } };
  $('pick-next').onclick = () => openCam({ kind: 'record', recipe: curRecipe.id, slot: curSlot, ing: curIng, type: pick.type, expr: pick.expr });

  $('hand-rows').onclick = e => { const b = e.target.closest('button[data-who]'); if (b) toMeasure(b.dataset.who, 'hands'); };
  $('measure-back').onclick = () => go(measureThen === 'pick' || measureThen === 'recipe' ? 'recipe' : measureThen === 'list' ? 'list' : 'hands');
  $('len-minus').onclick = () => { lenCm = Math.max(10, lenCm - 0.5); $('len-out').textContent = lenCm.toFixed(1); };
  $('len-plus').onclick = () => { lenCm = Math.min(25, lenCm + 0.5); $('len-out').textContent = lenCm.toFixed(1); };
  $('len-next').onclick = () => openCam({ kind: 'calib', who: curWho, lenCm, then: measureThen });

  $('rec-list').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const id = b.closest('.rec').dataset.id;
    const rec = db.records.find(r => r.id === id); if (!rec) return;
    if (b.dataset.act === 'del') {
      if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = '정말?'; return; }
      db.records = db.records.filter(r => r.id !== id); storeDB(); renderList(); return;
    }
    if (!db.people.me) { toast('따라 하려면 먼저 내 손 크기를 재 주세요'); toMeasure('me', 'list'); return; }
    curRecipe = RECIPES.find(r => r.id === rec.recipe) || curRecipe;
    openCam({ kind: 'follow', rec, type: rec.type, from: 'list' });
  };

  $('share-copy').onclick = () => {
    const text = JSON.stringify({ app: 'yomankeum', v: 3, records: db.records });
    $('share-text').value = text;
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('복사했어요. 카톡에 붙여 넣어 보내세요'), () => toast('아래 글을 길게 눌러 복사해 주세요'));
    else toast('아래 글을 길게 눌러 복사해 주세요');
  };
  $('share-import').onclick = importText;

  const leaveCam = () => {
    const k = mode && mode.kind;
    if (k === 'calib') go(mode.then === 'pick' || mode.then === 'recipe' ? 'recipe' : 'hands');
    else if (k === 'follow') go(mode.from || 'recipe');
    else go('recipe');
  };
  $('cam-back').onclick = leaveCam;
  $('cam-exit').onclick = leaveCam;
  $('cam-flip').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; hist = []; ema = {}; lastM = null; startCam(); };
  $('cam-voice').onclick = toggleVoice;
  $('done-ok').onclick = () => {
    const k = mode.kind;
    if (k === 'calib') go(mode.then || 'hands');
    else if (k === 'record') go('recipe');
    else go(mode.from || 'recipe');
  };
  $('done-retry').onclick = () => {
    finished = false; hist = []; ema = {}; okSince = 0; particles = [];
    mode.phase = null; mode.mv = null; mode.track = [];
    lastMsg = ''; lastM = null; shot = false; manualCm = null;
    $('cam-done').classList.add('hidden');
  };
}
