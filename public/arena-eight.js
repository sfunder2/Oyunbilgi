'use strict';
(()=>{
  const $=s=>document.querySelector(s);
  const button=$('#rigToggle'),controls=$('#rigControls'),notice=$('#rigNotice');
  let stage=null,loading=false,active=localStorage.getItem('arena.rig')==='on';
  let hero='buyucu',look={},target=null;
  function update(){
    button.setAttribute('aria-pressed',String(active));
    button.textContent=loading?'Hazırlanıyor…':active?'2D çizime dön':'3D kahraman';
    controls.hidden=!active||loading;
    if(stage)stage.attach(active?target:null,hero,look);
  }
  function fail(){
    stage=null;active=false;loading=false;
    localStorage.removeItem('arena.rig');update();
    notice.textContent='3D görüntü açılamadı. Çizim görünümü etkin.';
  }
  async function load(){
    if(!active||loading||stage||!target)return;
    loading=true;update();
    try{
      const module=await import('./arena-stage.mjs');
      stage=module.createStage(fail);loading=false;update();
    }catch{fail();}
  }
  function move(next){target=next;update();load();}
  button.onclick=()=>{
    active=!active;notice.textContent='';
    localStorage.setItem('arena.rig',active?'on':'off');
    update();load();
  };
  $('#rigLeft').onclick=()=>stage?.turn(-Math.PI/5);
  $('#rigRight').onclick=()=>stage?.turn(Math.PI/5);
  $('#rigStrike').onclick=()=>stage?.play('attack');
  window.ArenaEight={
    dress(id,equipment){
      hero=id||'buyucu';look=equipment;
      const img=$('#endingArt');
      img.dataset.hero=hero;
      update();
    },
    view(name){if(name==='auth'){hero='buyucu';look={};}move(name==='lobby'?$('#launch .launch-cast'):null);},
    question(kind,media){
      const clash=$('#arenaStage .clash');
      move(media?null:kind==='boss'?$('#bossWorld .boss-stage'):kind==='arena'&&!clash.hidden?clash:null);
      stage?.play('idle');
    },
    answer(correct){if(active&&target)stage?.play(correct?'attack':'hurt');},
    end(outcome){
      const banner=$('#winnerBanner');
      $('#endingArt').src='/arena-7/cast-'+hero+'.webp';
      move(banner);stage?.play(outcome);
      window.ArenaAtmosphere.finale(outcome);
    }
  };
  update();
})();
