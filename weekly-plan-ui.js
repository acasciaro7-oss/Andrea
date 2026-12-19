'use strict';

let weeklyDraft=null,weeklyScreen='form',weeklyOrigin='home',weeklyFormPrefs=null;
const planEuro=new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'});
const planDateLabel=new Intl.DateTimeFormat('it-IT',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
const displayPlanDate=date=>planDateLabel.format(new Date(date+'T12:00:00Z'));
const weeklyButton=(label,action,style='white',value)=>'<button type="button" class="btn '+style+'" data-a="'+action+'"'+(value===undefined?'':' data-v="'+esc(value)+'"')+'>'+label+'</button>';

function weeklyDefaults(){
 const saved=db.weeklyPrefs||{};
 return {
  start:today(),
  days:Array.isArray(saved.days)?saved.days.filter(day=>Number.isInteger(day)&&day>=0&&day<7):[0,1,2,3,4],
  meals:Array.isArray(saved.meals)?WeeklyPlan.meals.filter(meal=>saved.meals.includes(meal)):['Cena'],
  people:Number.isInteger(saved.people)&&saved.people>=1&&saved.people<=12?saved.people:db.people,
  store:WeeklyPlan.stores.includes(saved.store)?saved.store:'',
  budget:Number.isFinite(saved.budget)&&saved.budget>=0&&saved.budget<=2000?saved.budget:0,
  diet:['vegetariana','vegana','pescetariana'].includes(saved.diet)?saved.diet:'',
  minutes:[15,30,45,60,180].includes(saved.minutes)?saved.minutes:45,
  exclude:typeof saved.exclude==='string'?saved.exclude.slice(0,200):'',
  stove:saved.stove!==false,
  oven:saved.oven!==false
 };
}

function weeklyPrices(store){
 const saved=db.weeklyPrices?.[store]||{};
 return Object.fromEntries(Object.entries(saved).filter(([key,price])=>
  /^[a-z0-9 ]+\|(g|ml|pz)$/.test(key)&&price&&
  Number.isFinite(price.qty)&&price.qty>=1&&price.qty<=100000&&
  Number.isFinite(price.euros)&&price.euros>=.01&&price.euros<=1000));
}

function showWeeklyScreen(screen){
 weeklyScreen=screen;
 render();
 scrollTo(0,0);
 $('#weekly-title').focus({preventScroll:true});
}

function startWeeklyPage(){
 if(page!=='weekly')weeklyOrigin=page;
 close();
 weeklyDraft=null;
 weeklyFormPrefs=weeklyDefaults();
 page='weekly';
 showWeeklyScreen('form');
}

function weeklyBack(){
 if(weeklyScreen==='prices'||weeklyScreen==='swap'){showWeeklyScreen('preview');return;}
 if(weeklyScreen==='preview'){showWeeklyScreen('form');return;}
 page=weeklyOrigin;
 render();
 scrollTo(0,0);
 const launcher=$('#app .weekly-entry')||$('nav [data-v="weekly"]');
 launcher?.focus({preventScroll:true});
}

function reviewWeeklySaved(){
 if(!db.weeklyStart||!Kitchen.validDate(db.weeklyStart))return;
 if(page!=='weekly'){
  weeklyOrigin=page;
  weeklyFormPrefs=weeklyDefaults();
  page='weekly';
 }
 close();
 const prefs={...weeklyDefaults(),start:db.weeklyStart};
 const model={prefs,existing:db.plan,catalog:new Map(RECIPE_CATALOG.map(recipe=>[recipe.id,recipe])),items:db.items,prices:weeklyPrices(prefs.store),availableSlots:[]};
 weeklyDraft={model,entries:[],saved:true};
 showWeeklyScreen('preview');
}

function weeklyPage(){
 const titles={preview:weeklyDraft?.saved?'Il tuo menu salvato':'Anteprima del menu',prices:'Ingredienti e prezzi',swap:'Cambia ricetta'};
 const screen=weeklyScreen==='preview'?weeklyPreview():weeklyScreen==='prices'?weeklyPriceForm():weeklyScreen==='swap'?weeklySwapOptions():weeklyForm(weeklyFormPrefs||weeklyDefaults());
 return `<main class="weekly-page" aria-labelledby="weekly-title" data-screen="${weeklyScreen}">
  <header class="weekly-header">
   <button type="button" class="weekly-back" data-a="weeklyBack"><span aria-hidden="true">←</span> Indietro</button>
   <h1 id="weekly-title" tabindex="-1">Menu settimanale</h1>
   <p>Scegli quando cucinare e prepara la spesa per i tuoi pasti.</p>
  </header>
  <div class="weekly-content">${titles[weeklyScreen]?'<h2>'+titles[weeklyScreen]+'</h2>':''}${screen}</div>
 </main>`;
}

function buildWeeklyDraft(prefs,prices){
 const model=WeeklyPlan.makeDraft(prefs,db.plan,RECIPE_CATALOG,db.items,prices);
 weeklyDraft={model,entries:WeeklyPlan.generate(model)};
 weeklyFormPrefs=prefs;
 showWeeklyScreen('preview');
}

function weeklyForm(prefs){
 const options=(values,current)=>values.map(([value,label])=>'<option value="'+esc(value)+'"'+(value===current?' selected':'')+'>'+esc(label)+'</option>').join('');
 const checks=(name,values,selected)=>values.map(([value,label,short])=>'<label class="weekly-choice"><input type="checkbox" name="'+name+'" value="'+esc(value)+'" aria-label="'+esc(label)+'"'+(selected.includes(value)?' checked':'')+'><span>'+esc(short||label)+'</span></label>').join('');
 const saved=db.weeklyStart&&Kitchen.validDate(db.weeklyStart);
 return `
  ${saved?weeklyButton('Rivedi l’ultimo menu e i prezzi','weeklySaved','white full weekly-review'):''}
  <form id="weeklyForm" class="weekly-form">
   <section class="card weekly-group" aria-labelledby="weekly-meals-title">
    <h2 id="weekly-meals-title">Quando e per chi cucini</h2>
    <div class="grid2"><div><label class="label" for="weeklyStart">Data di inizio</label><input id="weeklyStart" name="start" class="field" type="date" min="${today()}" max="9998-12-24" value="${esc(prefs.start)}" required></div>
    <div><label class="label" for="weeklyPeople">Persone per pasto</label><input id="weeklyPeople" name="people" class="field" type="number" min="1" max="12" value="${prefs.people}" required></div></div>
    <fieldset><legend>Giorni in cui cucini</legend><div class="weekly-days">${checks('days',WeeklyPlan.weekdays.map((day,i)=>[i,day,day.slice(0,3)]),prefs.days)}</div></fieldset>
    <fieldset><legend>Pasti da pianificare</legend><div class="weekly-choices">${checks('meals',WeeklyPlan.meals.map(meal=>[meal,meal]),prefs.meals)}</div></fieldset>
   </section>
   <section class="card weekly-group" aria-labelledby="weekly-shop-title">
    <h2 id="weekly-shop-title">Spesa e budget</h2>
    <div class="grid2"><div><label class="label" for="weeklyStore">Supermercato</label><select class="field" id="weeklyStore" name="store">${options([['','Qualsiasi'],...WeeklyPlan.stores.map(store=>[store,store])],prefs.store)}</select></div>
    <div><label class="label" for="weeklyBudget">Budget (€)</label><input class="field" id="weeklyBudget" name="budget" type="number" min="0" max="2000" step=".01" value="${prefs.budget||''}" placeholder="Facoltativo"></div></div>
    <p class="muted">L’app calcola solo gli ingredienti che mancano in dispensa.</p>
   </section>
   <details class="card weekly-group weekly-preferences">
    <summary>Preferenze di cucina</summary>
    <div class="grid2"><div><label class="label" for="weeklyDiet">Alimentazione</label><select class="field" id="weeklyDiet" name="diet">${options([['','Tutto'],['vegetariana','Vegetariana'],['vegana','Vegana'],['pescetariana','Pescetariana']],prefs.diet)}</select></div>
    <div><label class="label" for="weeklyMinutes">Tempo per ricetta</label><select class="field" id="weeklyMinutes" name="minutes">${options([[15,'15 min'],[30,'30 min'],[45,'45 min'],[60,'60 min'],[180,'Qualsiasi']],prefs.minutes)}</select></div></div>
    <fieldset><legend>Attrezzatura che hai</legend><div class="weekly-choices">${checks('equipment',[['stove','Fornelli'],['oven','Forno']],[...(prefs.stove?['stove']:[]),...(prefs.oven?['oven']:[])])}</div></fieldset>
    <label class="label" for="weeklyExclude">Ingredienti da evitare</label><input class="field" id="weeklyExclude" name="exclude" maxlength="200" value="${esc(prefs.exclude)}" placeholder="Es. funghi, tonno">
    <p class="muted">Per allergeni e tracce verifica le etichette.</p>
   </details>
   <div class="weekly-primary"><button class="btn full" type="submit">Genera il menu</button></div>
  </form>`;
}

function weeklyPreview(){
 const {model,entries}=weeklyDraft,{prefs,catalog,existing,availableSlots,items,prices}=model;
 const basket=WeeklyPlan.forBudget(entries,existing,catalog,items,prices,prefs.start);
 const total=planEuro.format(basket.cents/100);
 const amount=basket.unknown?'Almeno '+total:total;
 const over=prefs.budget&&basket.cents>Math.round(prefs.budget*100);
 const within=prefs.budget&&!over&&!basket.unknown;
 const status=prefs.budget?
  '<span class="pill '+(within?'':'warn')+'">'+(over?'Oltre il budget':within?'Entro il budget stimato':'Budget da verificare')+'</span>':'';
 const bySlot=WeeklyPlan.slots(prefs.start,prefs.days,prefs.meals).map(slot=>{
  const index=entries.findIndex(entry=>entry.date===slot.date&&entry.meal===slot.meal),entry=entries[index];
  const occupied=existing.filter(p=>WeeklyPlan.occupied([p],slot));
  const names=occupied.map(p=>catalog.get(p.recipeId)?.name||'Ricetta non disponibile').join(', ');
  const name=entry?catalog.get(entry.recipeId).name:names||'Nessuna ricetta compatibile';
  const info=entry?entry.servings+' persone · '+catalog.get(entry.recipeId).minutes+' min':names?(weeklyDraft.saved?'':'Già pianificato'):'';
  return '<li class="card weekly-meal"><div><small>'+esc(displayPlanDate(slot.date))+' · '+esc(slot.meal)+'</small><strong>'+esc(name)+'</strong><small>'+info+'</small></div>'+
   (entry?weeklyButton('Cambia','weeklySwap','white',index):'')+'</li>';
 }).join('');
 const disclaimer=basket.estimated?'Prezzi indicativi. Puoi sostituirli con quelli del tuo supermercato.':'Totale degli ingredienti mancanti con un prezzo inserito.';
 return `
  <div class="card weekly-budget"><div class="row"><div><small>Spesa dei pasti · ${esc(prefs.store||'qualsiasi supermercato')}</small><strong>${amount}</strong></div>${status}</div>
  ${prefs.budget?'<small>Budget: '+planEuro.format(prefs.budget)+'</small>':''}
  ${basket.unknown?'<p>'+basket.unknown+' ingredienti senza prezzo.</p>':''}<p class="muted">${disclaimer}</p>
  ${basket.rows.length?weeklyButton('Ingredienti e prezzi','weeklyEditPrices','white full'):''}</div>
  ${weeklyDraft.saved?'':availableSlots.length===0?'<p class="notice">I pasti selezionati sono già nel tuo piano.</p>':entries.length<availableSlots.length?'<p class="notice">Alcuni pasti sono rimasti vuoti. Puoi cambiare giorni, attrezzatura o filtri.</p>':''}
  <ul class="weekly-list">${bySlot}</ul>
  <div class="weekly-actions">
   ${!weeklyDraft.saved&&over&&entries.length?weeklyButton('Ricalcola con questi prezzi','weeklyRegenerate','white full'):''}
   ${weeklyDraft.saved?weeklyButton('Tutti i pasti pianificati','planView','white full'):weeklyButton('Modifica impostazioni','weeklyBackToForm','white full')}
  </div>
  ${weeklyDraft.saved?'<div class="weekly-primary">'+weeklyButton('Apri lista della spesa','goPlanShop','full')+'</div>':
    entries.length?'<div class="weekly-primary">'+weeklyButton('Salva '+entries.length+(entries.length===1?' pasto':' pasti')+' nel piano','weeklyApply','full')+'</div>':''}`;
}

function weeklyPriceForm(){
 const {model,entries}=weeklyDraft,{catalog,existing,items,prices,prefs}=model;
 const {rows}=WeeklyPlan.forBudget(entries,existing,catalog,items,prices,prefs.start);
 return `
  <p class="muted">Spesa dei pasti per ${esc(prefs.store||'qualsiasi supermercato')}. Inserisci il prezzo per confezione o per quantità venduta. Lascia vuoti entrambi i campi per usare la stima di riferimento.</p>
  <form id="weeklyPriceForm">${rows.map((row,i)=>`
   <fieldset class="card weekly-price" data-key="${esc(row.key)}"><legend><b>${esc(row.name)}</b> · ${amountLabel(row.missing,row.unit)}</legend>
    ${row.price?'<small class="muted">'+(row.custom?'Prezzo inserito':'Stima di riferimento')+' · '+row.packs+' × '+amountLabel(row.price.qty,row.unit)+' · '+planEuro.format(row.cents/100)+'</small>':'<small class="muted">Prezzo da inserire</small>'}
    <div class="grid2"><div><label class="label" for="weeklyQty${i}">Quantità per acquisto (${esc(row.unit)})</label><input class="field" id="weeklyQty${i}" name="qty" type="number" min="1" max="100000" step="1" value="${row.custom?row.price.qty:''}" placeholder="${row.price?.qty||''}"></div>
    <div><label class="label" for="weeklyPrice${i}">Prezzo per acquisto (€)</label><input class="field" id="weeklyPrice${i}" name="euros" type="number" min=".01" max="1000" step=".01" value="${row.custom?row.price.euros:''}" placeholder="${row.price?.euros||''}"></div></div></fieldset>`).join('')}
   <div class="weekly-primary"><button class="btn full" type="submit">Aggiorna la stima</button></div>
  </form>`;
}

function weeklySwap(index){
 const {model,entries}=weeklyDraft,current=entries[index];
 if(!current)return;
 weeklyDraft.alternatives=WeeklyPlan.suggestions(model,entries.filter((_,i)=>i!==index),{date:current.date,meal:current.meal},current.recipeId);
 weeklyDraft.swapIndex=index;
 showWeeklyScreen('swap');
}

function weeklySwapOptions(){
 const {model,entries,alternatives,swapIndex}=weeklyDraft,current=entries[swapIndex];
 return '<p class="muted">'+esc(displayPlanDate(current.date))+' · '+esc(current.meal)+'</p>'+
  (alternatives.length?alternatives.map((entry,i)=>{
   const recipe=model.catalog.get(entry.recipeId);
   return '<div class="card weekly-meal"><div><strong>'+esc(recipe.name)+'</strong><small>'+recipe.minutes+' min · '+esc(recipe.category)+'</small></div>'+weeklyButton('Scegli','weeklyChoose','',i)+'</div>';
  }).join(''):'<p class="notice">Nessun’altra ricetta corrisponde ai filtri di questo menu.</p>');
}

document.addEventListener('submit',event=>{
 const form=event.target;
 if(form.id==='weeklyForm'){
  event.preventDefault();
  const data=new FormData(form),equipment=data.getAll('equipment');
  const prefs={
   start:data.get('start'),people:Number(data.get('people')),days:data.getAll('days').map(Number),meals:data.getAll('meals'),
   store:data.get('store'),budget:Number(data.get('budget')),diet:data.get('diet'),minutes:Number(data.get('minutes')),
   exclude:data.get('exclude'),stove:equipment.includes('stove'),oven:equipment.includes('oven')
  };
  if(!prefs.days.length||!prefs.meals.length){toast('Seleziona almeno un giorno e un pasto');return;}
  if(!Kitchen.validDate(prefs.start)||prefs.start<today()){toast('Controlla la data di inizio');return;}
  const current=weeklyDraft?.model;
  const prices=current?.prefs.store===prefs.store?current.prices:weeklyPrices(prefs.store);
  const submit=form.querySelector('button[type="submit"]');
  submit.disabled=true;
  submit.textContent='Sto preparando il menu…';
  requestAnimationFrame(()=>setTimeout(()=>{
   if(form.isConnected)buildWeeklyDraft(prefs,prices);
  },0));
 }
 if(form.id==='weeklyPriceForm'){
  event.preventDefault();
  const prices={...weeklyDraft.model.prices};
  for(const field of form.querySelectorAll('[data-key]')){
   const qty=field.querySelector('[name="qty"]').value,euros=field.querySelector('[name="euros"]').value;
   if(Boolean(qty)!==Boolean(euros)){toast('Per ogni prezzo servono quantità e importo');return;}
   if(qty)prices[field.dataset.key]={qty:Number(qty),euros:Number(euros)};
   else delete prices[field.dataset.key];
  }
  if(weeklyDraft.saved){
   const store=weeklyDraft.model.prefs.store;
   const previous=db;
   db={...db,weeklyPrices:{...db.weeklyPrices,[store]:prices}};
   if(!save()){db=previous;return;}
  }
  weeklyDraft.model.prices=prices;
  showWeeklyScreen('preview');
 }
});

document.addEventListener('click',event=>{
 const button=event.target.closest('button[data-a^="weekly"]');
 if(!button)return;
 event.preventDefault();
 switch(button.dataset.a){
  case 'weeklyStart': startWeeklyPage();break;
  case 'weeklyBack': weeklyBack();break;
  case 'weeklySaved': reviewWeeklySaved();break;
  case 'weeklyBackToForm': showWeeklyScreen('form');break;
  case 'weeklyRegenerate': buildWeeklyDraft(weeklyDraft.model.prefs,weeklyDraft.model.prices);break;
  case 'weeklyEditPrices': showWeeklyScreen('prices');break;
  case 'weeklySwap': weeklySwap(Number(button.dataset.v));break;
  case 'weeklyChoose':{
   const entry=weeklyDraft.alternatives[Number(button.dataset.v)];
   if(entry)weeklyDraft.entries[weeklyDraft.swapIndex]=entry;
   showWeeklyScreen('preview');
   break;
  }
  case 'weeklyApply':{
   const pending=weeklyDraft.entries.filter(entry=>!WeeklyPlan.occupied(db.plan,entry));
   if(!pending.length){toast('I pasti sono già nel piano');reviewWeeklySaved();break;}
   if(db.plan.length+pending.length>1000){toast('Il piano ha raggiunto il limite. Rimuovi qualche pasto e riprova.');break;}
   const previous=db,{start,...prefs}=weeklyDraft.model.prefs;
   db={...db,plan:[...db.plan,...pending.map(entry=>({...entry,id:id()}))],weeklyStart:start,weeklyPrefs:prefs,
    weeklyPrices:{...db.weeklyPrices,[prefs.store]:weeklyDraft.model.prices}};
   if(save()){
    reviewWeeklySaved();
    announceSaved(pending.length===1?'Pasto aggiunto al piano':'Menu aggiunto al piano');
   }else db=previous;
   break;
  }
 }
});
