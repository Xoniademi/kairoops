'use strict';

function check(ok, message) {
  if (!ok) throw new Error(message);
}
function shape(value, fields) {
  check(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).sort().join(' ') === fields.split(' ').sort().join(' ') &&
    fields.split(' ').every(k => Object.hasOwn(value, k)), 'Expected fields: ' + fields);
}
function list(items, max, min = 1) {
  check(Array.isArray(items) && items.length >= min && items.length <= max,
    'Expected an array with ' + min + ' to ' + max + ' entries');
  return items;
}
function label(x) {
  check(typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9 ._:/-]{0,63}$/.test(x)
    && x.trim() === x, 'Expected a short printable identifier');
  return x;
}
function unique(values) {
  check(new Set(values).size === values.length, 'Duplicate identifier or record');
  return values;
}
function qty(x, min = 0) {
  check(Number.isSafeInteger(x) && x >= min && x <= 1e9, 'Invalid integer quantity or cost');
  return x;
}
function parse(text) {
  check(typeof text === 'string' && text.length <= 4000000, 'Input too large');
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Invalid JSON'); }
  return data;
}

function stamp(t) {
  check(typeof t === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(t)
    && Number.isFinite(Date.parse(t)) && new Date(t).toISOString() === t.slice(0,-1)+'.000Z',
    'Use a real UTC second in YYYY-MM-DDTHH:MM:SSZ form');
  return t;
}
function upper(sorted, value) {
  let lo = 0, hi = sorted.length;
  while (lo < hi) {
    const mid = (lo+hi) >>> 1;
    if (sorted[mid] <= value) lo = mid+1;
    else hi = mid;
  }
  return lo;
}
// Sweep effective time. A Fenwick tree of prefix maxima by recording time
// answers both knowledge cutoffs without scanning the history per order.
function lookup(history, orders, asOf) {
  const events = list(history, 50000).slice();
  for (const e of events) {
    shape(e, 'effective recorded value');
    stamp(e.effective);
    stamp(e.recorded);
    qty(e.value);
  }
  unique(events.map(e => e.effective + '/' + e.recorded));
  const cmp = (a,b) => a < b ? -1 : a > b ? 1 : 0;
  events.sort((a,b) => cmp(a.effective,b.effective) || cmp(a.recorded,b.recorded));
  const times = events.map(e => e.recorded).sort();
  const tree = new Int32Array(times.length + 1);
  let pos = 0;
  function get(limit) {
    let best = 0;
    for (let i = upper(times,limit); i > 0; i -= i & -i) best = Math.max(tree[i],best);
    return events[best-1] || null;
  }
  return orders.map(order => {
    while (pos < events.length && events[pos].effective <= order.at) {
      const t = events[pos++].recorded;
      for (let i = upper(times,t); i < tree.length; i += i & -i) tree[i] = pos;
    }
    return [get(order.at),get(asOf)];
  });
}
function solve(input) {
  shape(input, 'asOf stock reserve orders');
  const asOf = stamp(input.asOf);
  const orders = list(input.orders, 20000).slice();
  for (const o of orders) {
    shape(o, 'id at units actual');
    label(o.id);
    qty(o.units,1);
    check(stamp(o.at) <= asOf, 'Review cutoff precedes an order');
    check(['send','hold'].includes(o.actual), 'Actual must be send or hold');
  }
  unique(orders.map(o => o.id));
  orders.sort((a,b) => a.at === b.at ? 0 : a.at < b.at ? -1 : 1);
  const stock = lookup(input.stock,orders,asOf);
  const reserve = lookup(input.reserve,orders,asOf);
  const summary = {orders:orders.length, incomplete:0, changed:0, mismatch:0, hindsightOnly:0};
  const results = orders.map((o,i) => {
    const [s0,s1] = stock[i], [r0,r1] = reserve[i];
    const decide = (s,r) => !s || !r ? null : s.value - o.units >= r.value ? 'send' : 'hold';
    const then = decide(s0,r0), corrected = decide(s1,r1);
    const stockOnly = decide(s1,r0), reserveOnly = decide(s0,r1);
    let reason = 'stable';
    if (!then || !corrected) {
      reason = 'incomplete';
      summary.incomplete++;
    } else {
      if (then !== o.actual) summary.mismatch++;
      if (then !== corrected) {
        summary.changed++;
        if (o.actual === then) summary.hindsightOnly++;
        reason = stockOnly === then
          ? (reserveOnly === then ? 'both_required' : 'reserve')
          : (reserveOnly === then ? 'stock' : 'either_sufficient');
      } else if (stockOnly !== then || reserveOnly !== then) reason = 'offsetting';
    }
    return {...o,then,stockOnly,reserveOnly,corrected,reason,
      evidence:{then:{stock:s0,reserve:r0}, corrected:{stock:s1,reserve:r1}}};
  });
  return {schema:1,asOf,summary,results};
}
if (typeof module !== 'undefined') module.exports = {solve,parse,lookup};
