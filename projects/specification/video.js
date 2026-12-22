const dialog=document.querySelector('#movie');
const player=dialog.querySelector('video');
const chapters=[...dialog.querySelectorAll('[data-cue]')];

function play(){
  // Native controls remain available if playback requires another gesture.
  player.play().catch(()=>{});
}
document.querySelector('#watch').addEventListener('click',event=>{
  if(!dialog.showModal||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  dialog.showModal();
  dialog.scrollTop=0;
  play();
});
document.querySelector('#dismiss').onclick=()=>dialog.close();
dialog.addEventListener('close',()=>player.pause());
dialog.addEventListener('click',event=>{
  if(event.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();
});
for(const button of chapters)button.onclick=()=>{
  player.currentTime=Number(button.dataset.cue);
  play();
};
function markChapter(){
  const current=chapters.filter(b=>Number(b.dataset.cue)<=player.currentTime).at(-1);
  for(const button of chapters){
    if(button===current)button.setAttribute('aria-current','true');
    else button.removeAttribute('aria-current');
  }
}
player.addEventListener('timeupdate',markChapter);
markChapter();
