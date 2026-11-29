/* M11-10: source copy is authoritative; only stat terminology is normalized. */
(function(root){'use strict';
function formal(text){return String(text??'').trim().replace(/\bATK\b/g,'공격력').replace(/\bAMP\b/g,'스킬 증폭').replace(/\bAS\b/g,'공격속도').replace(/\bDEF\b/g,'방어력').replace(/\bHP\b/g,'체력').replace(/\bCD\b/g,'재사용 대기시간').replace(/\bCC\b/g,'행동불능')}
function infusion(c){return formal(root.LIVEInfusionText?.explain?.(c)||c?.description||'')}
root.LIVEFormalText=Object.freeze({formal,infusion});
})(globalThis);
