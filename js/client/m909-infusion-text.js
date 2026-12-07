// M11-19: presentation reads the canonical infusion registry, not a second text table.
(function(root){'use strict';
const stage=t=>({gray:'1단계',blue:'2단계',purple:'3단계'}[t]||t);
const canonical=card=>root.LIVEInfusionCatalog?.find(c=>c.id===card?.id)||card;
function clean(text){return root.LIVEGameData?.normalize(text)||String(text||'');}
function summary(card){const c=canonical(card);return c?clean(c.summary||c.description):'';}
function explain(card){const c=canonical(card);return c?clean(c.detail||c.description):'';}
const summaries=Object.freeze(Object.fromEntries((root.LIVEInfusionCatalog||[]).map(c=>[c.id,c.summary])));
root.LIVEInfusionText=Object.freeze({stage,explain,clean,summary,summaries});
})(globalThis);
