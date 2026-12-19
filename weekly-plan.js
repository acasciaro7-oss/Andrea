'use strict';

const WeeklyPlan=(()=>{
 const weekdays=['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica'];
 const meals=['Pranzo','Cena'];
 const stores=['Aldi','Carrefour','Conad','Coop','Esselunga','Eurospin','Lidl','Penny','Altro'];
 const meats=new Set(['pollo','tacchino','hamburger','salsiccia','guanciale','prosciutto cotto','prosciutto']);
 // Generic example prices per purchase unit. Store-specific prices come from the user's entries.
 const reference=new Map();
 function priceGroup(names,unit,qty,euros){
  for(const name of names.split('|'))reference.set(Food.norm(name)+'|'+unit,{qty,euros});
 }
 priceGroup('Pasta|Farina','g',500,.90);
 priceGroup('Riso|Orzo|Farro|Couscous','g',500,1.90);
 priceGroup('Quinoa','g',250,2.50);
 priceGroup('Gnocchi','g',500,1.60);
 priceGroup('Passata di pomodoro','g',700,1.45);
 priceGroup('Ceci|Fagioli|Fagioli borlotti|Fagioli cannellini|Lenticchie|Mais','g',240,1.15);
 priceGroup('Piselli|Minestrone|Spinaci','g',450,1.95);
 priceGroup('Carote|Cipolla|Patate','g',1000,1.80);
 priceGroup('Broccoli|Cavolfiore|Finocchi|Cavolo|Zucca','g',500,1.65);
 priceGroup('Arance|Mele|Cetrioli|Melanzane|Peperoni|Pomodori|Zucchine','g',500,1.75);
 priceGroup('Asparagi|Carciofi|Funghi|Pomodorini','g',250,1.80);
 priceGroup('Insalata|Rucola','g',125,1.25);
 priceGroup('Capperi|Olive|Noci','g',100,1.75);
 priceGroup('Limone','pz',1,.55);
 priceGroup('Uova','pz',6,2.30);
 priceGroup('Latte','ml',1000,1.65);
 priceGroup('Panna','ml',200,1.50);
 priceGroup('Pane','g',500,2);
 priceGroup('Piadina','pz',3,2);
 priceGroup('Pasta sfoglia','g',230,1.60);
 priceGroup('Mozzarella','g',125,1.15);
 priceGroup('Feta|Ricotta|Formaggio spalmabile|Hummus|Tofu','g',200,2.25);
 priceGroup('Scamorza|Formaggio|Gorgonzola|Ricotta salata|Burro','g',200,2.65);
 priceGroup('Parmigiano|Pecorino','g',150,3.10);
 priceGroup('Pesto','g',190,2.20);
 priceGroup('Pollo|Tacchino|Salsiccia','g',400,4.30);
 priceGroup('Guanciale|Prosciutto cotto|Prosciutto','g',100,2.20);
 priceGroup('Hamburger','pz',2,3.60);
 priceGroup('Merluzzo|Gamberetti','g',300,4.80);
 priceGroup('Salmone','g',250,6);
 priceGroup('Tonno','g',160,3);

 const keyFor=row=>Food.norm(row.name)+'|'+row.unit;
 function basket(entries,catalog,items,prices){
  const rows=Kitchen.planNeeds(entries,catalog,items).filter(row=>row.missing>0).map(row=>{
   const key=keyFor(row), custom=Object.hasOwn(prices,key), price=custom?prices[key]:reference.get(key);
   const packs=price?Math.ceil(row.missing/price.qty-1e-8):null;
   const cents=price?Math.round(price.euros*100)*packs:null;
   return {...row,key,price,custom,packs,cents};
  });
  return {
   rows,
   cents:rows.reduce((total,row)=>total+(row.cents??0),0),
   unknown:rows.filter(row=>row.cents===null).length,
   estimated:rows.some(row=>row.price&&!row.custom)
  };
 }

 function slots(start,days,selectedMeals){
  const date=new Date(start+'T12:00:00Z'),result=[];
  for(let offset=0;offset<7;offset++){
   if(days.includes((date.getUTCDay()+6)%7)){
    for(const meal of meals.filter(meal=>selectedMeals.includes(meal)))result.push({date:date.toISOString().slice(0,10),meal});
   }
   date.setUTCDate(date.getUTCDate()+1);
  }
  return result;
 }
 const occupied=(plan,slot)=>plan.some(p=>p.date===slot.date&&(!p.meal||p.meal===slot.meal));
 function weekEntries(plan,start){
  const end=slots(start,[0,1,2,3,4,5,6],['Cena']).at(-1).date;
  return plan.filter(entry=>entry.date>=start&&entry.date<=end);
 }
 function budgetInputs(existing,catalog,items,start){
  const week=weekEntries(existing,start);
  const before=existing.filter(entry=>entry.date<start);
  const prior=Kitchen.planNeeds(before,catalog,items);
  const used=new Map();
  for(const {allocations} of prior)for(const {id,qty} of allocations)used.set(id,(used.get(id)||0)+qty);
  const stock=items.map(item=>used.has(item.id)?{...item,qty:Kitchen.consume(item,used.get(item.id),Kitchen.stock(item).unit)??item.qty}:item);
  return {week,stock};
 }
 function forBudget(entries,existing,catalog,items,prices,start){
  const {week,stock}=budgetInputs(existing,catalog,items,start);
  return basket([...week,...entries],catalog,stock,prices);
 }
 function family(recipe){
  const type=/^(pasta|riso|risotto|farro|orzo|zuppa|minestrone|frittata|pollo|tacchino|piadina|insalata|merluzzo|salmone|couscous|gnocchi|quinoa|tofu)\b/.exec(Food.norm(recipe.name));
  return type?.[1]||recipe.category;
 }
 function eligible(recipe,prefs,excluded){
  if(!['Primi','Secondi','Piatti unici','Zuppe'].includes(recipe.category)||recipe.minutes>prefs.minutes||
     recipe.ingredients.some(i=>!Kitchen.measure(i.qty,i.unit)))return false;
  if(prefs.diet==='vegetariana'&&!recipe.vegetarian||prefs.diet==='vegana'&&!recipe.vegan)return false;
  if(prefs.diet==='pescetariana'&&recipe.ingredients.some(i=>meats.has(Food.norm(i.name))))return false;
  if(recipe.ingredients.some(i=>excluded.some(name=>Food.matches(name,i.name)||(' '+Food.norm(i.name)+' ').includes(' '+name+' '))))return false;
  const steps=Food.norm(recipe.name+' '+recipe.steps.join(' '));
  if(!prefs.oven&&/\b(forno|inforn\w*|teglia|gratin\w*|cartoccio)\b/.test(steps))return false;
  if(!prefs.stove&&/\b(padella|pentola|pentolino|casseruola|fuoco|tegame|less\w*|boll\w*|fornell\w*|rosol\w*|salt\w*|sbollent\w*)\b/.test(steps))return false;
  return true;
 }

 function makeDraft(prefs,existing,recipes,items,prices){
  const catalog=new Map(recipes.map(recipe=>[recipe.id,recipe]));
  const availableSlots=slots(prefs.start,prefs.days,prefs.meals).filter(slot=>!occupied(existing,slot));
  const excluded=prefs.exclude.split(',').map(Food.norm).filter(Boolean);
  const compatible=recipes.filter(recipe=>eligible(recipe,prefs,excluded));
  const firstSlot=availableSlots[0];
  const families=new Map();
  if(firstSlot){
   const ranked=compatible.map(recipe=>{
    const single=basket([{...firstSlot,recipeId:recipe.id,servings:prefs.people}],catalog,items,prices);
    return {recipe,cost:single.cents+single.unknown*400+single.rows.length*35};
   }).sort((a,b)=>a.cost-b.cost||a.recipe.minutes-b.recipe.minutes);
   for(const {recipe} of ranked){
    const key=family(recipe),group=families.get(key)||[];
    if(group.length<6)group.push(recipe);
    families.set(key,group);
   }
  }
  return {catalog,availableSlots,compatible,pool:[...families.values()].flat(),items,prices,prefs,existing,budget:budgetInputs(existing,catalog,items,prefs.start)};
 }

 function suggestions(draft,entries,slot,omit){
  const {catalog,prices,prefs,pool,compatible,budget}=draft;
  const elsewhere=[...budget.week,...entries];
  const used=new Set(elsewhere.map(entry=>entry.recipeId));
  const inFamily=new Map();
  for(const entry of elsewhere){
   const recipe=catalog.get(entry.recipeId);
   if(recipe){const key=family(recipe);inFamily.set(key,(inFamily.get(key)||0)+1);}
  }
  const mainPool=pool.filter(recipe=>!used.has(recipe.id)&&recipe.id!==omit);
  const candidates=mainPool.length>=3?mainPool:compatible.filter(recipe=>!used.has(recipe.id)&&recipe.id!==omit);
  return candidates.map(recipe=>{
   const entry={...slot,recipeId:recipe.id,servings:prefs.people};
   const estimate=basket([...elsewhere,entry],catalog,budget.stock,prices);
   const familyPenalty=(inFamily.get(family(recipe))||0)*200;
   const categoryPenalty=elsewhere.filter(p=>p.date===slot.date&&catalog.get(p.recipeId)?.category===recipe.category).length*100;
   const excess=prefs.budget?Math.max(0,estimate.cents-Math.round(prefs.budget*100)):0;
   return {entry,score:estimate.cents+estimate.unknown*450+estimate.rows.length*20+familyPenalty+categoryPenalty+excess*12+recipe.minutes};
  }).sort((a,b)=>a.score-b.score||a.entry.recipeId.localeCompare(b.entry.recipeId)).slice(0,3).map(row=>row.entry);
 }
 function generate(draft){
  const entries=[];
  for(const slot of draft.availableSlots){
   const [entry]=suggestions(draft,entries,slot);
   if(entry)entries.push(entry);
  }
  return entries;
 }
 return {weekdays,meals,stores,slots,occupied,forBudget,makeDraft,suggestions,generate};
})();
