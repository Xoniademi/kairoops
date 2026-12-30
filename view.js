const meta = {
  name:'Kairoops', accent:'#34347c',tint:'#e8e8ff',icon:'M19 6a9 9 0 1 0 2 7M19 2v5h-5M12 7v6l4 2',
  field:'02   /   Decision replay',
  headline:'What did dispatch know at the time?',
  subtitle:'Hold the order time fixed. Replay it with the stock counts and reserve rules available then, and again with later corrections.',
  hint:'One stock pool per file. Use UTC timestamps to the second. Stock and reserve are absolute levels, including any earlier commitments. Each decision is evaluated independently.'
};
let active;
function resetView(){ active=0; }
function view(d,r) {
  const t = r.results[active], s = r.summary;
  const explain = {
    both_required:'Both corrections are needed to flip this decision. Each correction alone leaves it unchanged.',
    either_sufficient:'Either correction on its own flips the decision.',
    stock:'The stock correction alone flips the decision. Changing only the reserve does not.',
    reserve:'The reserve correction alone flips the decision. Changing only the stock does not.',
    offsetting:'The final decision looks unchanged, but at least one correction alone would have flipped it.',
    stable:'The result stays the same across all four combinations.',
    incomplete:'A stock count or rule was missing. There is too little evidence for a comparison.'
  };
  const cell = (title,value) => `<div class="cell ${!value?'':value===t.actual?'good':'hot'}"><small>${title}</small><strong>${value||'Unknown'}</strong></div>`;
  const time = x=>x.replace('T',' ').replace('Z',' UTC');
  return `<div class="split"><div class="stack"><section class="pane">
    <div class="row"><label for="order"><b>Order</b></label>
    <select id="order">${r.results.map((x,i)=>`<option value="${i}" ${i===active?'selected':''}>${esc(x.id)}</option>`).join('')}</select></div>
    <p>${time(t.at)} · ${fmt(t.units)} units · Recorded action <b>${t.actual}</b></p>
    <div class="grid">${cell('As known then',t.then)}${cell('Stock corrected',t.stockOnly)}${cell('Reserve corrected',t.reserveOnly)}${cell('Both corrected',t.corrected)}</div>
    <p>${explain[t.reason]}</p><small>Amber marks a difference from the recorded action. The rule sends an order if stock left after dispatch meets the reserve.</small>
    </section></div><div class="stack"><section class="pane hero">
    <span class="eyebrow">Matched then, differs in hindsight</span><strong class="big">${s.hindsightOnly} / ${s.orders}</strong>
    <p>Across all orders · reviewed at ${time(r.asOf)}</p></section>
    <section class="pane"><h2>Across the batch</h2>
    <div class="row">Result changed ${pill(s.changed)}</div>
    <div class="row">Already differed at the time ${pill(s.mismatch,s.mismatch>0)}</div>
    <div class="row">Missing evidence ${pill(s.incomplete,s.incomplete>0)}</div>
    </section></div></div>
    <div class="split">${['then','corrected'].map(k=>`<section class="pane"><h2>${k==='then'?'Available at dispatch':'Available at review'}</h2>${['stock','reserve'].map(key=>{
      const event = t.evidence[k][key];
      return `<div class="row"><b>${key==='stock'?'Stock':'Reserve'} · ${event ? fmt(event.value) : 'Unknown'}</b>${event?`<small>Effective ${time(event.effective)}<br>Recorded ${time(event.recorded)}</small>`:''}</div>`;
    }).join('')}</section>`).join('')}</div>`;
}
function wire() {
  $('order').onchange = e=>{active=Number(e.target.value);paint();$('order').focus({preventScroll:true});};
}
