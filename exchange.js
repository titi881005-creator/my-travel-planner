const currencies={TWD:'新台幣',VND:'越南盾',JPY:'日圓',USD:'美元',EUR:'歐元',KRW:'韓元',THB:'泰銖',HKD:'港幣',CNY:'人民幣',SGD:'新加坡幣',GBP:'英鎊',AUD:'澳幣',MYR:'馬來西亞令吉',IDR:'印尼盾'};
export function convert(amount,from,to,rates){
  if(!Number.isFinite(amount)||amount<0)throw Error('請輸入大於或等於 0 的金額');
  if(from===to)return amount;
  if(!(rates[from]>0)||!(rates[to]>0))throw Error('尚無這組幣別的匯率');
  const result=amount/rates[from]*rates[to];
  if(!Number.isFinite(result))throw Error('金額過大，請減少金額');
  return result;
}
export function validateRates(data){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(data?.date)||!data.twd)throw Error('匯率資料格式錯誤');
  const rates={};for(const code of Object.keys(currencies)){const rate=data.twd[code.toLowerCase()];if(!Number.isFinite(rate)||rate<=0)throw Error('匯率資料不完整');rates[code]=rate;}
  return {date:data.date,rates};
}
export async function fetchRates(fetcher=fetch){
  for(const url of ['https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/twd.json','https://latest.currency-api.pages.dev/v1/currencies/twd.json']){
    try{const response=await fetcher(url,{signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('查詢失敗');return validateRates(await response.json());}catch{}
  }
  throw Error('無法取得最新匯率，請檢查網路後重試');
}
if(typeof window!=='undefined')window.openExchange=()=>{
  const {h,modal}=window.tripbook;
  const amount=h('input',{id:'fx-amount',type:'number',min:0,step:'any',value:1000,inputMode:'decimal'});
  const select=(id,value)=>h('select',{id},Object.entries(currencies).map(([code,name])=>h('option',{value:code,selected:code===value},code+' '+name)));
  const from=select('fx-from','TWD'),to=select('fx-to','VND');
  const result=h('p',{'aria-live':'polite',style:'font-size:24px;font-weight:bold'}),status=h('p',{class:'note',role:'status'});
  let data=null,cached=false;
  const calculate=()=>{try{if(amount.value.trim()==='')throw Error('請輸入金額');const n=Number(amount.value);if(!Number.isFinite(n)||n<0)throw Error('請輸入大於或等於 0 的金額');if(!data&&from.value!==to.value){result.textContent='等待匯率資料';return;}const out=convert(n,from.value,to.value,data?.rates||{});result.textContent=new Intl.NumberFormat('zh-TW',{maximumFractionDigits:2}).format(out)+' '+to.value;}catch(e){result.textContent=e.message;}};
  const update=()=>{status.textContent=data?'匯率日期：'+data.date+(cached?'（離線快取，可能不是最新）':'（每日參考匯率）'):'尚無匯率資料';calculate();};
  const refresh=h('button',{class:'btn b',type:'button',onclick:async()=>{refresh.disabled=true;status.textContent='正在查詢匯率…';try{data=await fetchRates();cached=false;try{localStorage.setItem('tripbook.rates',JSON.stringify(data));}catch{}update();}catch(e){cached=!!data;update();status.textContent=e.message+(data?'。目前使用 '+data.date+' 的快取匯率。':'');}finally{refresh.disabled=false;}}},'更新匯率');
  const swap=h('button',{class:'btn w',type:'button',onclick:()=>{[from.value,to.value]=[to.value,from.value];calculate();}},'⇄ 交換幣別');
  const dialog=modal(h('section',{},h('h2',{},'💱 匯率換算'),h('label',{for:'fx-amount'},'金額'),amount,h('label',{for:'fx-from'},'從'),from,h('label',{for:'fx-to'},'換成'),to,h('div',{class:'row',style:'margin-top:14px'},swap,refresh),result,status,h('p',{class:'note'},'來源：Exchange API。僅供旅行估算；實際換匯依銀行、刷卡匯率及手續費計算。'),h('button',{class:'btn w',type:'button',onclick:()=>dialog.close()},'關閉')));
  amount.oninput=calculate;from.onchange=to.onchange=calculate;
  try{const saved=JSON.parse(localStorage.getItem('tripbook.rates'));if(saved){data=validateRates({date:saved.date,twd:Object.fromEntries(Object.entries(saved.rates).map(([k,v])=>[k.toLowerCase(),v]))});cached=true;}}catch{}
  update();refresh.click();
};
