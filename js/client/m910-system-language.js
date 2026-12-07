/* M11-10: source copy is authoritative; only stat terminology is normalized. */
(function(root){'use strict';
function formal(text){if(root.LIVEGameData)return root.LIVEGameData.normalize(text).trim();return String(text??'').trim().replace(/\bATK\b/g,'공격력').replace(/\bAMP\b/g,'스킬 증폭').replace(/\bAS\b/g,'공격 속도').replace(/\bDEF\b/g,'방어력').replace(/\bHP\b/g,'체력').replace(/\bCD\b/g,'재사용 대기시간').replace(/\bCC\b/g,'행동 불능').replace(/주력 공격 능력치|주\s*능력치|주스탯|적응형 능력치/g,'적응형').replace(/행동불능/g,'행동 불능')}
function infusion(c){return formal(root.LIVEInfusionText?.explain?.(c)||c?.description||'')}
root.LIVEFormalText=Object.freeze({formal,infusion});
})(globalThis);
