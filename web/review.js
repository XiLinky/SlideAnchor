const $=id=>document.getElementById(id);
const canvas=$("slide"), ctx=canvas.getContext("2d");
const template=document.documentElement.cloneNode(true);
template.querySelector("#case-data").textContent="";
for (const el of document.querySelectorAll("[data-icon]")) el.innerHTML=icon(el.dataset.icon);
for (const el of document.querySelectorAll("[data-close]")) el.onclick=()=>el.closest("dialog").close();
let packet, hashes, images, index=0, dirty=false, timer;
let scale=1, shiftX=0, shiftY=0, pointer;
const active=()=>packet.regions[index];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

function message(text) {
  clearTimeout(timer);
  $("toast").textContent=text;
  $("toast").hidden=false;
  timer=setTimeout(()=>$("toast").hidden=true,4000);
}

async function install(raw) {
  const next=normalizeCase(raw);
  const decoded=[];
  const digests=[];
  for (const region of next.regions) {
    const img=new Image();
    img.src=region.data;
    await img.decode();
    check(img.width<=1280 && img.height<=1280,"收到了过大的视野");
    decoded.push(img);
    digests.push(await digest(region.data));
  }
  if (dirty && !confirm("放弃未导出的复核意见，载入其他交接包？")) return;
  packet=next;
  images=decoded;
  hashes=digests;
  dirty=false;
  $("demo").hidden=(await digest(JSON.stringify(raw)))!==publicDemoHash;
  $("caseId").textContent=packet.caseId;
  selectRegion(0);
}

function renderQueue() {
  const {regions}=packet;
  $("list").replaceChildren();
  regions.forEach((r,i)=>{
    const button=document.createElement("button");
    button.className="entry";
    button.setAttribute("aria-current",i===index?"true":"false");
    const label=document.createElement("span"), badge=document.createElement("small");
    label.textContent=r.label;
    badge.dataset.state=r.status;
    badge.textContent=stateNames[r.status];
    button.append(images[i],label,badge);
    button.onclick=()=>selectRegion(i);
    $("list").append(button);
  });
  const selected=$("list").children[index];
  const offset=selected.getBoundingClientRect().top-$("list").getBoundingClientRect().top;
  if (offset<0 || offset+selected.offsetHeight>$("list").clientHeight) $("list").scrollTop+=offset;
  const remaining=regions.filter(r=>r.status==="pending").length;
  $("progress").textContent="待复核 "+remaining+" / "+regions.length;
  $("next").disabled=!regions.some((r,i)=>i!==index && r.status==="pending");
  for (const btn of $("choices").children) btn.setAttribute("aria-pressed",btn.dataset.status===active().status);
  $("badge").textContent=stateNames[active().status];
  $("badge").dataset.state=active().status;
}

function selectRegion(i) {
  index=i;
  pointer=null;
  const r=active();
  $("title").textContent=String(i+1).padStart(2,"0")+"   "+r.label;
  $("sourceNote").textContent=r.note;
  $("sourceNote").hidden=!r.note;
  $("comment").value=r.comment;
  $("bounds").textContent="原图区域  ("+r.x+", "+r.y+") · "+r.w+" × "+r.h;
  renderQueue();
  fit();
}

function render() {
  if (!packet) return;
  const r=active(), w=canvas.clientWidth, h=canvas.clientHeight;
  const ratio=Math.min(2,window.devicePixelRatio||1);
  if (canvas.width!==Math.round(w*ratio) || canvas.height!==Math.round(h*ratio)) {
    canvas.width=Math.round(w*ratio);
    canvas.height=Math.round(h*ratio);
  }
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.clearRect(0,0,w,h);
  const s=Math.min(w/r.w,h/r.h)*scale;
  shiftX=clamp(shiftX,-r.w*s/2,r.w*s/2);
  shiftY=clamp(shiftY,-r.h*s/2,r.h*s/2);
  const left=(w-r.w*s)/2+shiftX, top=(h-r.h*s)/2+shiftY;
  ctx.drawImage(images[index],left,top,r.w*s,r.h*s);
  $("percent").textContent=Math.round(scale*100)+"%";
  const focused=r.focusX!==undefined;
  $("clear").hidden=!focused;
  $("focus").textContent=focused ? "原图指点  X "+r.focusX+"  Y "+r.focusY : "未指点";
  if (focused) {
    const x=left+(r.focusX-r.x+.5)*s, y=top+(r.focusY-r.y+.5)*s;
    ctx.beginPath();
    ctx.arc(x,y,16,0,2*Math.PI);
    ctx.moveTo(x-5,y); ctx.lineTo(x+5,y);
    ctx.moveTo(x,y-5); ctx.lineTo(x,y+5);
    ctx.strokeStyle="#163e3f"; ctx.lineWidth=6; ctx.stroke();
    ctx.strokeStyle="#79ffe1"; ctx.lineWidth=3; ctx.stroke();
  }
  return {left,top,s};
}

function fit() {
  scale=1;
  shiftX=shiftY=0;
  render();
}
function zoom(factor,x=0,y=0) {
  const updated=clamp(scale*factor,1,10);
  shiftX=x+(shiftX-x)*updated/scale;
  shiftY=y+(shiftY-y)*updated/scale;
  scale=updated;
  if (scale===1) fit();
  else render();
}
$("in").onclick=()=>zoom(1.3);
$("out").onclick=()=>zoom(1/1.3);
$("fit").onclick=fit;
new ResizeObserver(render).observe(canvas);
canvas.onwheel=e=>{
  e.preventDefault();
  zoom(Math.exp(-e.deltaY*.002),e.offsetX-canvas.clientWidth/2,e.offsetY-canvas.clientHeight/2);
};
canvas.onpointerdown=e=>{
  if (!e.isPrimary || !packet || e.button!==0) return;
  canvas.setPointerCapture(e.pointerId);
  pointer={x:e.clientX,y:e.clientY,sx:shiftX,sy:shiftY,drag:false};
};
canvas.onpointermove=e=>{
  if (!pointer || !e.isPrimary) return;
  const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
  if (Math.hypot(dx,dy)>4) pointer.drag=true;
  if (pointer.drag) {
    shiftX=pointer.sx+dx;
    shiftY=pointer.sy+dy;
    render();
  }
};
canvas.onpointerup=e=>{
  if (!pointer || !e.isPrimary) return;
  const drag=pointer.drag;
  pointer=null;
  if (drag) return;
  const {left,top,s}=render(),r=active();
  const x=r.x+Math.floor((e.offsetX-left)/s),y=r.y+Math.floor((e.offsetY-top)/s);
  if (!inBox(r,x,y)) return message("指点在视野范围外");
  r.focusX=x; r.focusY=y;
  dirty=true;
  render();
};
canvas.onpointercancel=()=>pointer=null;
$("clear").onclick=()=>{
  delete active().focusX;
  delete active().focusY;
  dirty=true;
  render();
};
$("comment").oninput=e=>{active().comment=e.target.value;dirty=true;};
for (const button of $("choices").children) button.onclick=()=>{
  active().status=button.dataset.status;
  dirty=true;
  renderQueue();
};
$("next").onclick=()=>{
  const n=packet.regions.length;
  for (let k=1;k<n;k++) {
    const j=(index+k)%n;
    if (packet.regions[j].status==="pending") return selectRegion(j);
  }
};

$("load").onclick=()=>$("input").click();
$("input").onchange=async e=>{
  const f=e.target.files[0];
  e.target.value="";
  if (!f) return;
  $("load").disabled=true;
  try {
    check(f.size<=maxPacket,"文件超过 48 MiB");
    const data=JSON.parse(await f.text());
    if (data.type!=="FeatureCollection") return await install(data);
    const merged=mergeReceipt(packet,hashes,data);
    if (!confirm("用回执替换 "+data.features.length+" 处对应视野的状态、意见和指点？")) return;
    packet=merged;
    dirty=true;
    selectRegion(index);
    message("已载入回执");
  } catch(err) {
    message(err.constructor===Error?err.message:"文件无效，未载入");
  } finally { $("load").disabled=false; }
};

function save(text,type,suffix) {
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([text],{type}));
  a.download=packet.caseId+suffix;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  $("output").close();
}
$("export").onclick=()=>{
  if (!packet) return;
  const counts=Object.keys(stateNames).map(key=>packet.regions.filter(r=>r.status===key).length);
  $("summary").textContent=Object.values(stateNames).map((name,i)=>name+" "+counts[i]).join("   ·   ");
  $("disputes").disabled=!counts[2];
  $("output").showModal();
};
$("receipt").onclick=()=>{
  save(JSON.stringify(makeReceipt(packet,hashes),null,2),"application/geo+json",".review.geojson");
  dirty=false;
};
function shareFields(all) {
  const regions=all ? packet.regions : packet.regions.filter(r=>r.status==="discuss");
  if (!regions.length) return;
  const doc=template.cloneNode(true);
  try {
    doc.querySelector("#case-data").textContent=casePayload({...packet,regions});
    save("<!doctype html>\n"+doc.outerHTML,"text/html",all?".review.html":".discussion.html");
    if (all) dirty=false;
  } catch(err) { $("output").close();message(err.message); }
}
$("disputes").onclick=()=>shareFields(false);
$("allFields").onclick=()=>shareFields(true);
$("demo").onclick=()=>$("instructions").showModal();
$("copy").onclick=async()=>{
  $("prompt").select();
  try {
    await navigator.clipboard.writeText($("prompt").value);
    $("copy").textContent="已复制";
  } catch {
    $("copy").textContent="已选中口令";
  }
};
install(JSON.parse($("case-data").textContent)).catch(()=>message("交接包载入失败，请核对格式并使用 HTTPS 或本地浏览器打开"));
