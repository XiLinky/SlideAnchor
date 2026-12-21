"use strict";
// Snapshot the unmodified studio so recipients can re-export without nesting files.
const pristine = document.documentElement.cloneNode(true);
const project = JSON.parse(document.getElementById("project").textContent);
pristine.querySelector("#project").textContent = "";
const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const canvas = $("slide"), ctx = canvas.getContext("2d"), map = $("map");
for (const el of document.querySelectorAll("[data-icon]")) el.innerHTML = icon(el.dataset.icon);

let image, fileName, fingerprint, points = [], selected = -1, dirty = false;
let W, H, view, adding = false, visible = true, draft, toastTimer;
let revision = 0, embedded = false;
let quiz = null, recording = null, undoRecord = null;
const motion = {time:0, playing:false, frame:0, detached:false};
const fitScale = () => Math.min(W / image.width, H / image.height);
const stageCenter = () => ({x: W / 2, y: H / 2});
const screen = p => ({x: (p.x - view.x) * view.z + W / 2, y: (p.y - view.y) * view.z + H / 2});
const world = p => ({x: (p.x - W / 2) / view.z + view.x, y: (p.y - H / 2) / view.z + view.y});
const isInside = p => p.x >= 0 && p.y >= 0 && p.x < image.width && p.y < image.height;
const number = i => String(i+1).padStart(2,"0");

function toast(message) {
  $("toast").textContent = message;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").hidden = true, 2600);
}

function resetView(cover = false) {
  const z = cover ? Math.max(W / image.width, H / image.height) : fitScale();
  view = {x: image.width/2, y: image.height/2, z};
}

function redraw() {
  if (!image) return;
  view.x = clamp(view.x, 0, image.width-1);
  view.y = clamp(view.y, 0, image.height-1);
  ctx.clearRect(0,0,W,H);
  const origin = screen({x:0,y:0});
  ctx.drawImage(image, origin.x, origin.y, image.width * view.z, image.height * view.z);
  $("percent").textContent = Math.round(view.z * 100) + "%";
  $("markers").hidden = !visible || !!quiz;
  if (quiz) paintGuess();
  else if (visible && !motion.playing && !recording) drawPath();
  for (const [i, marker] of Array.from($("markers").children).entries()) {
    if (!points[i]) continue;
    const p = screen(points[i]);
    marker.hidden = (motion.playing && i !== selected) || p.x < 0 || p.y < 0 || p.x > W || p.y > H;
    marker.style.left = p.x + "px";
    marker.style.top = p.y - 28 + "px";
  }
  const m = map.getContext("2d");
  m.drawImage(image, 0,0,map.width,map.height);
  const x = map.width/image.width, y = map.height/image.height;
  m.fillStyle = "#172f395c";
  m.beginPath();
  m.rect(0,0,map.width,map.height);
  const rect = [-origin.x*x/view.z, -origin.y*y/view.z, W*x/view.z, H*y/view.z];
  m.rect(...rect);
  m.fill("evenodd");
  m.lineWidth = 4;
  m.strokeStyle = "#00bba0";
  m.strokeRect(...rect);

}

function resize() {
  const previousFit = image && view ? fitScale() : 0;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  W = canvas.clientWidth;
  H = canvas.clientHeight;
  canvas.width = Math.round(W * ratio);
  canvas.height = Math.round(H * ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);
  if (image) {
    if (!view) resetView(); 
    else if (previousFit) view.z *= fitScale()/previousFit;
    redraw();
  }
}
new ResizeObserver(resize).observe(canvas);
resize();

function updateList() {
  $("count").textContent = points.length;
  $("list").replaceChildren();
  $("markers").replaceChildren();
  points.forEach((point,i) => {
    const marker = document.createElement("button");
    marker.className = "marker" + (i === selected ? " selected" : "");
    marker.textContent = number(i);
    marker.title = point.name;
    marker.setAttribute("aria-label","定位 " + point.name);
    marker.onclick = () => locate(i);
    $("markers").append(marker);
    const row = document.createElement("div");
    const wrap = document.createElement("div");
    row.className = "row";
    const jump = document.createElement("button");
    jump.className = "jump";
    jump.innerHTML = '<canvas width="112" height="112"></canvas><span class="meta"><strong></strong><small></small></span>';
    const strong = jump.querySelector("strong");
    const index = document.createElement("b");
    index.textContent = number(i);
    strong.append(index,point.name);
    jump.querySelector("small").textContent = clock(i*stationSeconds) + "  ·  " + magnification(point).toFixed(1)+"×";
    const thumb = jump.querySelector("canvas").getContext("2d");
    const side = Math.min(image.width,image.height) * .13;
    thumb.drawImage(image,point.x-side/2,point.y-side/2,side,side,0,0,112,112);
    jump.onclick = () => locate(i);
    const edit = document.createElement("button");
    edit.dataset.icon = "pencil";
    edit.innerHTML = icon("pencil");
    edit.title = "编辑 " + point.name;
    edit.setAttribute("aria-label", edit.title);
    edit.onclick = () => editPoint(point, i);
    edit.disabled = jump.disabled = !!recording;
    row.append(jump,edit);
    wrap.className = i === selected ? "active" : "";
    wrap.append(row);
    if (i === selected && point.note) {
      const note = document.createElement("div");
      note.className = "note";
      note.textContent = point.note;
      wrap.append(note);
    }
    $("list").append(wrap);
  });
  if (!points.length) $("list").textContent = "暂无镜头";
  controls();
  redraw();
}

function locate(i) {
  if (recording || quiz) return;
  pause();
  setMode(false);
  showMarkers(true);
  seek(i*stationSeconds+travelSeconds);
  reveal();
}
function reveal() {
  const list = $("list"), row = list.children[selected];
  if (!row) return;
  const offset = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
  if (offset < 0 || offset + row.offsetHeight > list.clientHeight) list.scrollTop += offset;
}

function editPoint(p, i = -1) {
  pause();
  if (!image || !isInside(p)) return toast("位置在图像之外");
  if (i < 0 && points.length >= 200) return toast("最多 200 个镜头");
  draft = {x: Math.floor(p.x), y: Math.floor(p.y), i, pos:i,
    zoom:i>=0 ? magnification(p) : clamp(view.z/fitScale(),.5,24)};
  $("earlier").parentElement.hidden = i<0;
  orderButtons();
  $("name").value = p.name || "镜头 " + number(points.length);
  $("note").value = p.note || "";
  $("formTitle").textContent = (i < 0 ? "新建" : "编辑") + "镜头 · " + draft.x + ", " + draft.y;
  $("remove").hidden = i < 0;
  $("edit").showModal();
  $("name").select();
}

$("close").onclick = () => $("edit").close();
$("editor").onsubmit = e => {
  e.preventDefault();
  const name = $("name").value.trim();
  if (!name) return $("name").focus();
  const {x,y,i} = draft;
  if (i>=0) points.splice(i,1);
  selected = i < 0 ? selected+1 : draft.pos;
  points.splice(selected,0,{x,y,name,note:$("note").value.trim(),zoom:draft.zoom});
  resetPlayback();
  motion.time=selected*stationSeconds+travelSeconds;
  dirty = true;
  $("edit").close();
  setMode(false);
  showMarkers(true);
  updateList();
  reveal();
};
$("remove").onclick = () => {
  if (!confirm("删除这个镜头？")) return;
  points.splice(draft.i,1);
  selected = Math.min(draft.i,points.length-1);
  resetPlayback();
  dirty = true;
  $("edit").close();
  updateList();
};
function orderButtons() {
  $("earlier").disabled = draft.pos<=0;
  $("later").disabled = draft.pos>=points.length-1;
  if (draft.i>=0) $("formTitle").textContent="编辑镜头 · 第 "+(draft.pos+1)+" 站";
}
$("earlier").onclick = ()=>{draft.pos--; orderButtons();};
$("later").onclick = ()=>{draft.pos++; orderButtons();};

function setMode(pin) {
  adding = pin;
  $("stage").classList.toggle("add",pin);
  $("pan").setAttribute("aria-pressed",!pin);
  $("pin").setAttribute("aria-pressed",pin);
}
function showMarkers(show) {
  visible = show;
  $("visibility").title = show ? "隐藏镜头" : "显示镜头";
  $("visibility").setAttribute("aria-label",$("visibility").title);
  $("visibility").innerHTML = icon(show ? "eye" : "eye-off");
  $("markers").hidden = !show || !!quiz;
  redraw();
}
$("pin").onclick = () => { pause(); setMode(true); };
$("pan").onclick = () => { pause(); setMode(false); };
$("visibility").onclick = () => { pause(); showMarkers(!visible); };
$("centerPin").onclick = () => editPoint(world(stageCenter()));
function manualView() {
  if (motion.playing || motion.frame) pause();
  if (points.length && !quiz && !recording && motion.time>0 && motion.time<duration()) motion.detached = true;
  if (recording) waitForStop();
  controls();
}
$("fit").onclick = () => { manualView(); resetView(); redraw(); };
function zoom(factor, at = stageCenter()) {
  manualView();
  const p = world(at);
  view.z = clamp(view.z * factor, fitScale() / 2, fitScale() * 24);
  const q = world(at);
  view.x += p.x - q.x;
  view.y += p.y - q.y;
  redraw();
}
$("in").onclick = () => zoom(1.3);
$("out").onclick = () => zoom(1/1.3);
map.onclick = e => {
  manualView();
  view.x = e.offsetX / map.clientWidth * image.width;
  view.y = e.offsetY / map.clientHeight * image.height;
  redraw();
};
const pointer = e => ({x:e.clientX-canvas.getBoundingClientRect().left, y:e.clientY-canvas.getBoundingClientRect().top});
const contacts = new Map();
let tap = null;
canvas.onwheel = e => {
  e.preventDefault();
  zoom(Math.exp(-.0015 * e.deltaY),pointer(e));
};
canvas.onpointerdown = e => {
  if (!image || e.button!==0) return;
  manualView();
  canvas.setPointerCapture(e.pointerId);
  contacts.set(e.pointerId,pointer(e));
  tap = contacts.size === 1 ? pointer(e) : null;
};
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
canvas.onpointermove = e => {
  if (!image) return;
  const p = pointer(e), w = world(p);
  $("cursor").textContent = isInside(w) ? "X "+Math.floor(w.x)+"   Y "+Math.floor(w.y) : "";
  const prev = contacts.get(e.pointerId);
  if (!prev) return;
  contacts.set(e.pointerId,p);
  if (tap && distance(tap,p)>4) tap=null;
  if (contacts.size===2) {
    const other = [...contacts.values()].find(q => q!==p);
    zoom(distance(other,p)/Math.max(1,distance(other,prev)),other);
  } else if (!adding) {
    view.x -= (p.x-prev.x)/view.z;
    view.y -= (p.y-prev.y)/view.z;
    redraw();
  }
};
canvas.onpointerup = e => {
  if (contacts.delete(e.pointerId) && tap) {
    const point=world(pointer(e));
    if (quiz) guess(point);
    else if (adding) editPoint(point);
  }
  if (recording && !contacts.size) waitForStop();
  tap=null;
};
canvas.onlostpointercapture = e => contacts.delete(e.pointerId);
canvas.onpointerleave = () => $("cursor").textContent="";

function confirmReplace() {
  return !dirty || confirm("尚有未导出的更改，继续并替换当前镜头？");
}
async function openImage(file) {
  const id = ++revision;
  const next = new Image();
  const url = file ? URL.createObjectURL(file) : null;
  try {
    next.src = url || project.data;
    await next.decode();
    if (next.width * next.height > 40000000) throw Error();
    let hash = "";
    if (file && globalThis.crypto?.subtle) {
      const digest = await crypto.subtle.digest("SHA-256",await file.arrayBuffer());
      hash = [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
    }
    if (id!==revision || !confirmReplace()) return;
    resetProject();
    embedded = !file;
    image=next;
    fingerprint = file ? hash : project.sha256 || "";
    fileName=file?.name || project.image;
    $("filename").textContent=fileName;
    $("example").hidden=!!file || !project.example;
    $("size").textContent=image.width+" × "+image.height+" px";
    points=file ? [] : project.points.map(p => ({...p}));
    selected=points.length ? 0 : -1;
    dirty=false;
    map.width=320;
    map.height=clamp(Math.round(320*image.height/image.width),64,240);
    map.style.width=map.width/2+"px";
    map.style.height=map.height/2+"px";
    setMode(false);
    resetView(!file && project.example && W/H>1.15 && W/H<2);
    showMarkers(true);
    updateList();
    if (!file && project.mode==="quiz") startQuiz();
  } catch {
    toast("无法打开图像，请使用 4000 万像素以内的 PNG、JPEG 或 WebP");
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}

$("save").onclick = () => {
  download(JSON.stringify(routeData(),null,2),"application/json",fileName+".points.json");
  dirty=false;
};
$("open").onclick = () => $("imageInput").click();
$("load").onclick = () => $("jsonInput").click();
$("restore").onclick = () => openImage();
$("imageInput").onchange = e => {
  const file=e.target.files[0];
  e.target.value="";
  if (!file) return;
  if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size>64*1024*1024)
    return toast("仅支持不超过 64 MB 的 JPEG、PNG 与 WebP");
  openImage(file);
};
$("jsonInput").onchange = async e => {
  const file=e.target.files[0];
  e.target.value="";
  if (!file) return;
  try {
    if (file.size>1024*1024) throw Error();
    const data=JSON.parse(await file.text());
    if (data.image!==fileName || data.width!==image.width || data.height!==image.height ||
        (data.sha256 && data.sha256!==fingerprint)) return toast("镜头与当前图像不匹配");
    if (!Array.isArray(data.points) || data.points.length>200) throw Error();
    const next=data.points.map(({x,y,name,note="",zoom})=>{
      if (!Number.isInteger(x) || !Number.isInteger(y) || !isInside({x,y}) ||
        typeof name!=="string" || !name.trim() || name.length>40 ||
        typeof note!=="string" || note.length>300) throw Error();
      if (zoom!==undefined && (!Number.isFinite(zoom) || zoom<.5 || zoom>24)) throw Error();
      return {x,y,name,note,zoom};
    });
    if (!confirmReplace()) return;
    resetProject();
    points=next;
    selected=points.length ? 0 : -1;
    dirty=false;
    setMode(false);
    showMarkers(true);
    updateList();
    toast("已导入 "+points.length+" 个镜头");
  } catch {
    toast("镜头文件格式或坐标无效");
  }
};
