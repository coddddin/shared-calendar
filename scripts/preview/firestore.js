const day = new Date();
const dateKey = `${day.getFullYear()}-${String(day.getMonth()+1).padStart(2,'0')}-${String(day.getDate()).padStart(2,'0')}`;
const records = {'users/preview-user': {highlights: [], schedules: {[dateKey]: [
  {id:'one',text:'프로젝트 기획 검토',category:'업무',color:'#1a73e8',time:'오전 09:30',writer:'나'},
  {id:'two',text:'산책과 장보기',category:'개인',color:'#34a853',time:'오전 10:00',writer:'나'},
  {id:'three',text:'사용자 경험 점검 결과 정리하기',category:'업무',color:'#a142f4',time:'오전 11:00',writer:'나'}
]}}};
const listeners = new Map();
const snap = key => ({exists:()=>Boolean(records[key]),data:()=>structuredClone(records[key])});
const notify = key => (listeners.get(key)||new Set()).forEach(cb=>cb(snap(key)));
export const doc = (_db,collection,id) => `${collection}/${id}`;
export const arrayUnion = (...values) => ({kind:'union',values});
export const arrayRemove = (...values) => ({kind:'remove',values});
export function onSnapshot(key,callback) {
  if(!listeners.has(key)) listeners.set(key,new Set());
  listeners.get(key).add(callback);
  const timer = setTimeout(()=>callback(snap(key)),150);
  return ()=>{clearTimeout(timer);listeners.get(key).delete(callback);};
}
function merge(target,data) {
  for(const [path,value] of Object.entries(data)) {
    const parts=path.split('.'); let container=target;
    for(const part of parts.slice(0,-1)) container=container[part] ||= {};
    const key=parts[parts.length-1];
    if(value?.kind==='union') container[key]=[...(container[key]||[]),...value.values];
    else if(value?.kind==='remove') container[key]=(container[key]||[]).filter(item=>!value.values.some(v=>JSON.stringify(v)===JSON.stringify(item)));
    else if(value && typeof value==='object' && !Array.isArray(value)) merge(container[key] ||= {}, value);
    else container[key]=value;
  }
}
export async function setDoc(key,data) { await new Promise(r=>setTimeout(r,300)); merge(records[key] ||= {}, data); notify(key); }
export const updateDoc = setDoc;
export async function runTransaction(_db,fn) {
  const writes=[];
  await fn({get:async key=>snap(key),set:(key,data)=>writes.push(()=>setDoc(key,data)),update:(key,data)=>writes.push(()=>setDoc(key,data)),delete:key=>writes.push(()=>{delete records[key];notify(key);})});
  for(const write of writes) await write();
}
