// L.I.V.E. M9-07 purple augment design register (balance v1.0).
(function(root){'use strict';
const catalog=typeof module==='object'&&module.exports?require('./infusion-catalog.js'):root.LIVEInfusionCatalog;
const CARDS=Object.freeze(catalog.filter(c=>c.tier==='purple').map(c=>Object.freeze({...c})));
const byId=Object.freeze(Object.fromEntries(CARDS.map(c=>[c.id,c])));
const version='M9-07/PURPLE-BALANCE-2026-11-08';
const api={CARDS,byId,version};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.LIVEPurpleCards=api;
})(globalThis);
