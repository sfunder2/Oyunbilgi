// Yalnızca cihazdaki kişisel geçmiş; hesap XP'si, ganimet, sıralama ve sunucuya etki etmez.
const PREFIX='oyunbilgi.avci.record.v1.';
const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000;
const slug=(value,fallback)=>typeof value==='string'&&/^[a-z0-9-]{1,40}$/.test(value)?value:fallback;
export const recordKey=(region,cls)=>PREFIX+slug(region,'mezarlik')+'.'+slug(cls,'avci');
export function readRecord(storage,region,cls){
  try{
    const v=JSON.parse(storage.getItem(recordKey(region,cls)));
    if(v&&count(v.kills)&&count(v.seconds)&&count(v.level)&&typeof v.won==='boolean')return v;
  }catch{}
  return null;
}
export function validRun(run){return !!run&&count(run.kills)&&count(run.seconds)&&count(run.level)&&run.level>=1&&typeof run.success==='boolean';}
export function nextRecord(record,run){
  if(!validRun(run))return record;
  return {kills:Math.max(record?.kills||0,run.kills),seconds:Math.max(record?.seconds||0,run.seconds),level:Math.max(record?.level||0,run.level),won:!!record?.won||run.success};
}
export function challengeFor(record){
  if(!record?.won)return {kind:'win',label:'İlk zaferini kazan'};
  return {kind:'kills',target:record.kills+1,label:'Kişisel rekoru geç: '+(record.kills+1)+' düşman'};
}
export function challengeProgress(challenge,kills){
  return challenge.kind==='kills'&&count(kills)?Math.min(kills,challenge.target)+' / '+challenge.target+' düşman':'İlk zaferini kazan';
}
export function recordRun(storage,region,cls,run){
  if(!validRun(run))return null;
  const before=readRecord(storage,region,cls),after=nextRecord(before,run);
  const challenge=challengeFor(before);
  const achieved=challenge.kind==='win'?run.success:run.kills>=challenge.target;
  try{storage.setItem(recordKey(region,cls),JSON.stringify(after));}catch{return {after,challenge,achieved,persisted:false};}
  return {after,challenge,achieved,persisted:true};
}
