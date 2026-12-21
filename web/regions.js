// No embedded source image, paths or frame history in this output.
function regionCrops() {
  const w=$("cropWidth").valueAsNumber, h=Math.round(w*2/3);
  check(points.length<=32,"复核包最多支持 32 个镜头");
  check(Number.isInteger(w) && w>=3 && w<=1280 && w<=image.width && h<=image.height &&
    !(w===image.width && h===image.height),"请使用较小的裁片宽度");
  return points.map((p,i)=>{
    const x=clamp(p.x-Math.floor(w/2),0,image.width-w);
    const y=clamp(p.y-Math.floor(h/2),0,image.height-h);
    const crop=document.createElement("canvas");
    crop.width=w;
    crop.height=h;
    const c=crop.getContext("2d");
    c.fillStyle="white";
    c.fillRect(0,0,w,h);
    c.drawImage(image,x,y,w,h,0,0,w,h);
    crop.title=p.name;
    return {crop,box:{id:"r"+(i+1),x,y,w,h,label:p.name,note:p.note,
      focusX:p.x,focusY:p.y}};
  });
}
function previewRegions() {
  const preview=$("cropPreview");
  preview.replaceChildren();
  try {
    for (const item of regionCrops()) preview.append(item.crop);
    $("sendCase").disabled=false;
  } catch(err) {
    preview.textContent=err.message;
    $("sendCase").disabled=true;
  }
}
$("cropWidth").oninput=previewRegions;
$("sendCase").onclick=()=>{
  const caseId=$("caseName").value;
  $("caseName").setCustomValidity(validId(caseId)?"":"仅限英文字母、数字、下划线和短横线");
  if (!$("caseName").reportValidity()) return;
  try {
    const regions=regionCrops().map(({box,crop})=>({...box,data:crop.toDataURL("image/jpeg",.92)}));
    const data=normalizeCase({schema:caseSchema,caseId,width:image.width,height:image.height,regions});
    download(casePayload(data),"application/json",caseId+".case.json");
    $("shareBox").close();
  } catch(err) {
    $("cropPreview").textContent=err.message;
  }
};
