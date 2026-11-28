// Offline xsh JSON compatibility. No network, subprocess, auth or publish.
// Source contract: benoitpetit/xsh@01bb2f049734ca1252b25af8ae8a5102b6689730.
import {ID,HANDLE,safeUrl,postUrl,dedupe} from '../lib/scout/normalize.mjs';
import {POST_SCHEMA,validate} from '../lib/scout/schema.mjs';
const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():null;
const id=v=>typeof v==='string'&&ID.test(v);
const handle=v=>typeof v==='string'&&HANDLE.test(v);
const url=(v,max)=>{const s=typeof v==='string'?safeUrl(v):null;return s&&s.length<=max?s:null;};
// Go integer fields default to zero; missing and observed zero are indistinguishable.
const metric=v=>Number.isSafeInteger(v)&&v>0&&v<=1e12?v:null;
export function normalizeXshExport(input,{start_time,end_time,retrieved_at}={}){
 const start=iso(start_time),end=iso(end_time),retrieved=iso(retrieved_at);
 if(!start||!end||!retrieved||start>=end||end>retrieved||Date.parse(end)-Date.parse(start)>7*86400000)throw Error('INVALID_WINDOW');
 const plain=Array.isArray(input),items=plain?input:input?.items;
 if(!Array.isArray(items)||items.length>100||(!plain&&(typeof input.has_more!=='boolean'||('next_cursor' in input&&typeof input.next_cursor!=='string'))))throw Error('INVALID_XSH_EXPORT');
 const counts={input:items.length,accepted:0,invalid:0,outside_window:0,collapsed_repost:0,duplicates:0},posts=new Map();
 for(const p of items){
  if(!p||typeof p!=='object'||!id(p.id)||!handle(p.author_handle)||typeof p.author_name!=='string'||!p.author_name.trim()||p.author_name.length>200||typeof p.text!=='string'||p.text.length>50000||!iso(p.created_at)||typeof p.is_retweet!=='boolean'){counts.invalid++;continue;}
  // Upstream returns original tweet with is_retweet=true, not actual repost ID.
  if(p.is_retweet){counts.collapsed_repost++;continue;}
  const created=iso(p.created_at);
  if(created<start||created>=end){counts.outside_window++;continue;}
  if(posts.has(p.id)){counts.duplicates++;continue;}
  const relationships=[];
  if(id(p.reply_to_id)){
   const h=handle(p.reply_to_handle)?p.reply_to_handle:null;
   relationships.push({type:'reply',post_id:p.reply_to_id,url:postUrl(p.reply_to_id,h),author_handle:h,reference_resolved:false});
  }
  if(id(p.quoted_tweet?.id)){
   const q=p.quoted_tweet,h=handle(q.author_handle)?q.author_handle:null;
   relationships.push({type:'quote',post_id:q.id,url:postUrl(q.id,h),author_handle:h,reference_resolved:!!(h&&typeof q.text==='string'&&iso(q.created_at))});
  }
  const media=(Array.isArray(p.media)?p.media:[]).slice(0,16).map(m=>({type:['photo','video','animated_gif'].includes(m?.type)?m.type:'unknown',url:url(m?.url,2048)??url(m?.preview_url,2048),duration_ms:null}));
  const links=[...new Set((p.text.match(/https?:\/\/[^\s<>"'、。！？）]+/gu)??[]).map(x=>url(x.replace(/[.,;!?]+$/u,''),4096)).filter(Boolean))].slice(0,30);
  const e=p.engagement??{};
  const post={id:p.id,url:postUrl(p.id,p.author_handle),author:{name:p.author_name,handle:p.author_handle},created_at:created,text:p.text,relationships,quote_urls:relationships.filter(r=>r.type==='quote').map(r=>r.url),retrieved_at:retrieved,media,has_image:media.some(m=>m.type==='photo'),has_video:media.some(m=>['video','animated_gif'].includes(m.type)),links,has_links:links.length>0,metrics:{likes:metric(e.likes),reposts:metric(e.retweets),replies:metric(e.replies),quotes:metric(e.quotes),views:metric(e.views)},provenance:{backend:'xsh_import',source_type:'x_post',content_trust:'untrusted_external',verification_status:'candidate_only',relation_completeness:'partial',text_completeness:'api_text'}};
  try{validate(POST_SCHEMA,post);}catch{counts.invalid++;continue;}
  posts.set(p.id,post);
 }
 counts.accepted=posts.size;
 return {source:'xsh_offline_export',coverage:'bounded_unverified',has_more:plain?null:input.has_more,window:{start_time:start,end_time:end},counts,posts:dedupe([...posts.values()])};
}
export function compareXshToBaseline(imported,baseline){
 if(!Array.isArray(baseline)||baseline.length>1000||baseline.some(p=>!p||!id(p.id)||!iso(p.created_at)))throw Error('INVALID_BASELINE');
 const ids=new Set(baseline.filter(p=>{const t=iso(p.created_at);return t>=imported.window.start_time&&t<imported.window.end_time;}).map(p=>p.id));
 const resultIds=new Set(imported.posts.map(p=>p.id));
 return {baseline_unique:ids.size,xsh_unique:resultIds.size,overlap:[...resultIds].filter(x=>ids.has(x)).length,xsh_only:[...resultIds].filter(x=>!ids.has(x)).length,baseline_only:[...ids].filter(x=>!resultIds.has(x)).length,coverage:'not_measured',primary_source_verification:'pending',media_gap_verification:'pending'};
}
