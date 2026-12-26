/**
 * Runs before React hydrates so failures in RustJX's bootstrap chunks can still
 * be recovered. Keep this as plain ES5-compatible JavaScript: it is injected
 * verbatim into the document head.
 */
export const chunkRecoveryScript = `(function(){
var busy=false,leaving=false,key='animesice:chunk-recovery',max=2,windowMs=30000,healthyMs=10000;
var pattern=/loading chunk|loading css chunk|failed to fetch dynamically imported module|importing a module script failed|chunkloaderror|loadingchunkerror/i;
function isVisible(){return typeof document==='undefined'||!document.visibilityState||document.visibilityState==='visible'}
function exhausted(){window.__ANIMESICE_CHUNK_RECOVERY_EXHAUSTED__=true;window.dispatchEvent(new Event('animesice:chunk-recovery-exhausted'))}
function recover(value,asset){
  if(leaving||!isVisible())return;
  var text=((value&&value.message)||'')+' '+((value&&value.name)||'');
  if(!asset&&!pattern.test(text))return;
  if(busy)return;
  busy=true;
  try{
    var now=Date.now(),state=JSON.parse(sessionStorage.getItem(key)||'null');
    if(!state||typeof state.startedAt!=='number'||typeof state.attempts!=='number'||state.startedAt>now||now-state.startedAt>windowMs)state={startedAt:now,attempts:0};
    if(state.attempts>=max){exhausted();return}
    state.attempts+=1;
    sessionStorage.setItem(key,JSON.stringify(state));
    var url=new URL(location.href);
    url.searchParams.set('__chunk_retry',String(now));
    location.replace(url.href);
  }catch(error){exhausted()}
}
window.addEventListener('beforeunload',function(){leaving=true});
window.addEventListener('pagehide',function(){leaving=true});
window.addEventListener('pageshow',function(){leaving=false});
window.addEventListener('focus',function(){leaving=false});
if(typeof document!=='undefined'&&document.addEventListener){document.addEventListener('visibilitychange',function(){if(isVisible())leaving=false});}
window.addEventListener('error',function(event){
  var target=event.target;
  var source=target&&(target.tagName==='SCRIPT'?target.src:(target.tagName==='LINK'&&target.rel==='stylesheet'?target.href:''));
  var asset=typeof source==='string'&&(source.indexOf(location.origin+'/chunks/')===0||source.indexOf(location.origin+'/assets/rustjx-v1-')===0);
  recover(event.error||event,asset);
},true);
window.addEventListener('unhandledrejection',function(event){recover(event.reason,false)});
window.addEventListener('animesice:chunk-error',function(){recover({name:'ChunkLoadError'},false)});
setTimeout(function(){
  if(busy||leaving)return;
  try{
    sessionStorage.removeItem(key);
    var clean=new URL(location.href);
    if(clean.searchParams.has('__chunk_retry')){
      clean.searchParams.delete('__chunk_retry');
      history.replaceState(history.state,'',clean.href);
    }
  }catch(error){}
},healthyMs);
})();`;
