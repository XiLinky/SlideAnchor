const stationSeconds = 4, travelSeconds = 1.35;
const magnification = point => point.zoom ?? 2.65;
const duration = () => points.length * stationSeconds;
const clock = t => [Math.floor(t/60), Math.floor(t%60)].map(n=>String(n).padStart(2,"0")).join(":");
const ease = t => t*t*(3-2*t);
const shortSide = () => Math.min(image.width,image.height);

function drawPath() {
  if (points.length<2) return;
  ctx.save();
  ctx.beginPath();
  for (const [i,p] of points.entries()) {
    const b=screen(p);
    if (!i) ctx.moveTo(b.x,b.y);
    else {
      const a=screen(points[i-1]);
      const lift = clamp(Math.abs(a.x-b.x)*.2, 12, 95);
      ctx.quadraticCurveTo((a.x+b.x)/2,(a.y+b.y)/2+(i%2?-lift:lift),b.x,b.y);
    }
  }
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#1a323a60";
  ctx.stroke();
  ctx.setLineDash([6,5]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#faffff";
  ctx.stroke();
  ctx.restore();
}

function timeline() {
  $("scrub").max = duration();
  $("scrub").value = motion.time;
  $("scrub").style.setProperty("--progress",(100*motion.time/(duration()||1))+"%");
  $("time").textContent = clock(motion.time)+" / "+clock(duration());
}

function controls() {
  timeline();
  const text = motion.playing ? "暂停" : motion.detached ? "回到导览" :
      motion.time>=duration() && points.length ? "重新播放" : motion.time ? "继续" : "播放导览";
  $("play").innerHTML = icon(motion.playing?"pause":"play")+text;
  for (const id of ["play","prev","next","speed","scrub","quizMode"])
    $(id).disabled = !points.length || !!recording;
  $("prev").disabled ||= selected<=0;
  $("next").disabled ||= selected>=points.length-1;
  $("player").hidden = !!quiz;
  $("route").hidden = !!quiz;
  $("quiz").hidden = !quiz;
  $("stage").classList.toggle("quiz", !!quiz);
  $("tourMode").setAttribute("aria-pressed",!quiz);
  $("quizMode").setAttribute("aria-pressed",!!quiz);
  $("record").innerHTML = recording ? icon("square")+"结束录制" : icon("circle-dot")+"开始录制";
  $("record").classList.toggle("recording", !!recording);
  $("reticle").hidden = !recording;
  $("captureTitle").textContent = recording ? "已收录 "+recording.count+" 个镜头" : "录制路线";
  $("revert").hidden = !undoRecord || !!recording;
  $("status").hidden = !(recording || motion.detached || motion.playing);
  $("status").textContent = recording ? "录制中 · "+recording.count+" 站" :
      motion.detached ? "已接管" : "导览中 · "+number(selected);
  $("sendQuiz").disabled = !points.length;
  for (const id of ["share","open","load","save","restore","pin","centerPin"])
    $(id).disabled = !!recording;
}

function pause() {
  cancelAnimationFrame(motion.frame);
  motion.playing = false;
  motion.frame = 0;
  controls();
  redraw();
}

function resetPlayback() {
  motion.time = 0;
  motion.detached = false;
  undoRecord = null;
  pause();
}

function resetProject() {
  quiz = null;
  resetPlayback();
}

function camera(p) {
  return p ? {x:p.x,y:p.y,z:fitScale()*magnification(p)}
           : {x:image.width/2,y:image.height/2,z:fitScale()};
}

// Pull back on long moves so adjacent close-ups retain their spatial context.
function interpolate(a,b,t) {
  const u = ease(clamp(t,0,1));
  const arc = clamp(distance(a,b)/shortSide(),0,.65);
  return {x:a.x+(b.x-a.x)*u, y:a.y+(b.y-a.y)*u,
    z:Math.exp(Math.log(a.z)*(1-u)+Math.log(b.z)*u-4*u*(1-u)*arc)};
}

function seek(seconds) {
  if (!points.length) return;
  motion.time=clamp(seconds,0,duration());
  motion.detached=false;
  const i=Math.min(points.length-1, Math.floor(motion.time/stationSeconds));
  view=interpolate(camera(points[i-1]),camera(points[i]),(motion.time-i*stationSeconds)/travelSeconds);
  if (selected!==i) {
    selected=i;
    updateList();
    reveal();
  } else {
    timeline();
    redraw();
  }
}

function play() {
  if (motion.playing) return pause();
  setMode(false);
  showMarkers(true);
  const from = motion.detached ? {...view} : null;
  const initial = motion.time>=duration()?0:motion.time;
  motion.playing=true;
  seek(initial);
  const destination={...view};
  const start=performance.now();
  let last=start;
  controls();
  function frame(now) {
    if (from && now-start < 500) {
      view=interpolate(from,destination,(now-start)/500);
      redraw();
    } else {
      seek(motion.time+(now-last)*Number($("speed").value)/1000);
    }
    last=now;
    if (motion.time>=duration()) pause();
    else motion.frame=requestAnimationFrame(frame);
  }
  motion.frame=requestAnimationFrame(frame);
}
$("play").onclick = play;
$("prev").onclick = () => locate(selected-1);
$("next").onclick = () => locate(selected+1);
$("scrub").oninput = e => {
  const at=Number(e.target.value);
  pause();
  seek(at);
  controls();
};

// Commit only stable, spatially distinct views. A manual cut is always allowed.
function waitForStop() {
  clearTimeout(recording.timer);
  recording.timer=setTimeout(()=>{
    if (recording && !contacts.size) capture(false);
  },750);
}
function capture(force) {
  if (points.length>=200) return toast("最多 200 个镜头");
  const p=points[selected];
  if (!force && p && distance(view,p)*view.z < Math.min(W,H)*.14 &&
      Math.abs(Math.log(view.z/camera(p).z))<.18) return;
  const shot = {x:Math.floor(view.x),y:Math.floor(view.y),zoom:clamp(view.z/fitScale(),.5,24),
    name:"镜头 "+number(points.length),note:""};
  points.splice(++selected,0,shot);
  motion.time=selected*stationSeconds+travelSeconds;
  recording.count++;
  dirty=true;
  updateList();
  reveal();
}

$("capture").onclick = () => recording ? capture(true) : editPoint(world(stageCenter()));
$("record").onclick = () => {
  if (recording) {
    clearTimeout(recording.timer);
    const count=recording.count;
    undoRecord=count ? recording.saved : null;
    recording=null;
    toast(count ? "已加入 "+count+" 个镜头" : "未新增镜头");
  } else {
    resetPlayback();
    setMode(false);
    recording={count:0,saved:{points:points.slice(),selected,dirty}};
    waitForStop();
  }
  updateList();
};
$("revert").onclick = () => {
  ({points,selected,dirty}=undoRecord);
  resetPlayback();
  updateList();
  if (selected>=0) locate(selected);
};

function startQuiz() {
  if (!points.length || recording) return;
  setMode(false);
  pause();
  motion.detached=false;
  quiz={i:0, missed:new Set()};
  question();
}
function question() {
  pause();
  $("clueBox").hidden=false;
  $("answer").hidden=false;
  $("review").hidden=true;
  quiz.done=false;
  quiz.guess=null;
  quiz.hit=false;
  resetView();
  const p=points[quiz.i];
  const clue=$("clue"), c=clue.getContext("2d");
  const sw=shortSide()*.24, sh=sw*clue.height/clue.width;
  c.fillStyle="#dfe7e7";
  c.fillRect(0,0,clue.width,clue.height);
  c.drawImage(image,p.x-sw/2,p.y-sh/2,sw,sh,0,0,clue.width,clue.height);
  $("question").textContent = "局部线索 · "+number(quiz.i)+" / "+points.length;
  $("prompt").textContent = "这块细节在哪里？";
  $("feedback").textContent = "目标是十字中心";
  $("answer").disabled=false;
  $("advance").disabled=true;
  $("advance").innerHTML=(quiz.i===points.length-1?"完成挑战":"下一站")+icon("arrow-right");
  controls();
  redraw();
}
function guess(p) {
  if (quiz.done || !isInside(p)) return;
  quiz.guess=p;
  if (distance(p,points[quiz.i])<=Math.max(1,shortSide()*.025)) {
    quiz.hit=true;
    revealAnswer();
  } else {
    quiz.missed.add(quiz.i);
    $("feedback").textContent="还没找到，再试一次";
    redraw();
  }
}
function paintGuess() {
  const target=quiz.done ? points[quiz.i] : quiz.guess;
  if (!target) return;
  const p=screen(target);
  ctx.save();
  ctx.beginPath();
  ctx.arc(p.x,p.y,17,0,Math.PI*2);
  ctx.strokeStyle="white";
  ctx.lineWidth=7;
  ctx.stroke();
  ctx.strokeStyle=quiz.done?"#00786c":"#e45626";
  ctx.lineWidth=4;
  ctx.stroke();
  ctx.restore();
}
function revealAnswer() {
  if (!quiz.hit) quiz.missed.add(quiz.i);
  quiz.done=true;
  const p=points[quiz.i], from={...view}, start=performance.now();
  $("prompt").textContent=(quiz.hit?"找到了 · ":"位置揭晓 · ")+p.name;
  $("feedback").textContent=p.note || "第 "+number(quiz.i)+" 站";
  $("answer").disabled=true;
  $("advance").disabled=false;
  function fly(now) {
    view=interpolate(from,camera(p),(now-start)/700);
    redraw();
    motion.frame=now-start<700?requestAnimationFrame(fly):0;
  }
  motion.frame=requestAnimationFrame(fly);
}
function exitQuiz() {
  if (!quiz) return;
  const i=quiz.i;
  quiz=null;
  pause();
  locate(i);
}
$("answer").onclick=revealAnswer;
$("advance").onclick=()=>{
  if (quiz.finished) return exitQuiz();
  if (quiz.i+1===points.length) {
    pause();
    quiz.finished=true;
    $("question").textContent="挑战完成";
    $("clueBox").hidden=$("answer").hidden=true;
    $("advance").innerHTML=icon("route")+"回到导览";
    $("review").hidden=!quiz.missed.size;
    $("prompt").textContent=quiz.missed.size?"复习路线":"全部一次找到";
    $("feedback").textContent=Array.from(quiz.missed, i=>number(i)+" · "+points[i].name).join("\n");
  } else {
    quiz.i++;
    question();
  }
};
$("quizMode").onclick=()=>{ if (!quiz) startQuiz(); };
$("restart").onclick=startQuiz;
$("tourMode").onclick=exitQuiz;

function download(text,type,name) {
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([text],{type}));
  link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),3000);
}
function routeData() {
  const data={image:fileName,width:image.width,height:image.height,points};
  if (fingerprint) data.sha256=fingerprint;
  return data;
}

function exportStory(mode) {
  const data=routeData();
  data.mode=mode==="review"?"tour":mode;
  if (mode==="review") data.points=Array.from(quiz.missed,i=>points[i]);
  data.example=embedded && !!project.example;
  if (embedded) data.data=project.data;
  else {
    // Re-encode the raster only. Do not forward original EXIF or local paths.
    const raster=document.createElement("canvas");
    raster.width=image.width;
    raster.height=image.height;
    raster.getContext("2d").drawImage(image,0,0);
    data.data=raster.toDataURL("image/png");
    if (!data.data.startsWith("data:image/png;")) return toast("图像过大，无法打包");
  }
  const doc=pristine.cloneNode(true);
  // Even a literal closing script tag in an imported note must remain data.
  doc.querySelector("#project").textContent=JSON.stringify(data).replaceAll("<","\\u003c");
  download("<!doctype html>\n"+doc.outerHTML,"text/html","SlideAnchor-"+mode+".html");
  if (mode!=="review") dirty=false;
  $("shareBox").close();
}
function shareOptions(review) {
  pause();
  $("sendTour").hidden=$("sendQuiz").hidden=review;
  $("sendReview").hidden=!review;
  $("handoff").hidden=review || !points.length;
  if (!$("handoff").hidden) {
    $("caseName").value=embedded && project.example ? "CAM16-DEMO" : "";
    $("cropWidth").value=Math.min(300,image.width);
    previewRegions();
  }
  const count=review ? quiz.missed.size : points.length;
  $("shareTitle").textContent=fileName+" · "+count+" 个镜头";
  $("shareBox").showModal();
}
$("share").onclick=()=>shareOptions(false);
$("review").onclick=()=>shareOptions(true);
$("sendReview").onclick=()=>exportStory("review");
$("cancelShare").onclick=()=>$("shareBox").close();
$("sendTour").onclick=()=>exportStory("tour");
$("sendQuiz").onclick=()=>exportStory("quiz");
openImage();
