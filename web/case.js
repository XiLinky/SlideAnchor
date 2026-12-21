// Shared packet contract for the studio and the standalone review page.
const caseSchema = "slideanchor.case/v1";
const maxPacket = 48 * 1024 * 1024;
const stateNames = {pending:"待复核",verified:"已核对",discuss:"需讨论"};
const validId = s => typeof s==="string" && /^[A-Za-z0-9_-]{1,64}$/.test(s);
const validText = (s,limit) => typeof s==="string" && Array.from(s).length<=limit;
const inBox = (r,x,y) => Number.isInteger(x) && Number.isInteger(y) &&
  x>=r.x && x<r.x+r.w && y>=r.y && y<r.y+r.h;

function check(test,msg) {
  if (!test) throw new Error(msg);
}

function decision(r,record) {
  const {status="pending",comment="",focusX,focusY}=record;
  check(typeof status==="string" && Object.hasOwn(stateNames,status) && validText(comment,1000),
        "复核字段无效");
  if (focusX!==undefined || focusY!==undefined)
    check(inBox(r,focusX,focusY),"指点坐标越界");
  return {status,comment,focusX,focusY};
}

function normalizeCase(packet) {
  const {schema,caseId,width,height,regions}=packet;
  check(schema===caseSchema && validId(caseId),"交接包版本或编号无效");
  check([width,height].every(n=>Number.isSafeInteger(n) && n>0 && n<=2147483647),"图像尺寸无效");
  check(Array.isArray(regions) && regions.length>=1 && regions.length<=32,"请提供 1 至 32 个视野");
  const ids=new Set();
  const clean=regions.map(r=>{
    const {id,x,y,w,h,label,note="",data}=r;
    check(validId(id) && !ids.has(id),"视野编号无效或重复");
    ids.add(id);
    check([x,y,w,h].every(Number.isInteger) && w>0 && h>0 && x>=0 && y>=0 &&
      x+w<=width && y+h<=height && !(w===width && h===height),"视野越界或包含完整图像");
    check(validText(label,60) && label.trim() && validText(note,500),"标题或备注无效");
    check(typeof data==="string" && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(data),
          "视野必须是内嵌 JPEG");
    return {id,x,y,w,h,label,note,data,...decision(r,r)};
  });
  return {schema,caseId,width,height,regions:clean};
}

function casePayload(packet) {
  const json=JSON.stringify(packet).replaceAll("<","\\u003c");
  check(new Blob([json]).size<=maxPacket,"交接包超过 48 MiB，请减少视野");
  return json;
}

function regionRing({x,y,w,h}) {
  return [[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];
}

async function digest(text) {
  check(globalThis.crypto?.subtle,"指纹校验需要本地文件或 HTTPS");
  const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("");
}

function makeReceipt(packet,hashes) {
  const {caseId,width:slideWidth,height:slideHeight}=packet;
  const features=packet.regions.map((r,i)=>{
    const properties={objectType:"annotation",name:r.label,label:r.label,regionId:r.id,
      caseId,slideWidth,slideHeight,imageDigest:hashes[i],...decision(r,r)};
    return {type:"Feature",properties,geometry:{type:"Polygon",coordinates:[regionRing(r)]}};
  });
  return {type:"FeatureCollection",schema:"slideanchor.receipt/v1",features};
}

// Validate the entire reply before changing even one item. Partial replies from
// a discussion handoff may update a strict subset of the original fields.
function mergeReceipt(packet,hashes,reply) {
  const mismatch="回执与当前视野不匹配，未修改";
  check(reply.type==="FeatureCollection" && reply.schema==="slideanchor.receipt/v1" &&
        Array.isArray(reply.features) && reply.features.length>0 && reply.features.length<=packet.regions.length,mismatch);
  const changed=new Set();
  const regions=packet.regions.slice();
  for (const feature of reply.features) {
    const p=feature.properties, i=regions.findIndex(r=>r.id===p.regionId);
    check(i>=0 && !changed.has(i) && p.caseId===packet.caseId && p.slideWidth===packet.width &&
          p.slideHeight===packet.height && p.imageDigest===hashes[i] && p.label===regions[i].label &&
          typeof p.status==="string" && typeof p.comment==="string" &&
          feature.type==="Feature" && feature.geometry?.type==="Polygon" &&
          JSON.stringify(feature.geometry.coordinates)===JSON.stringify([regionRing(regions[i])]),mismatch);
    changed.add(i);
    regions[i]={...regions[i],...decision(regions[i],p)};
  }
  return {...packet,regions};
}
