/** Друге покоління, карбон, саме шолом (не Evo і не запчастина). */
export function isTargetHelmet(name: string): boolean {
  const n = name.toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ");
  const secondGen = /exo ?tech (2|ii|ⅱ)(?![\w.,])/.test(n);
  const carbon = /carbon|carbone|carbonio/.test(n);
  const excluded = /\bevo\b|visier|visor|pinlock|visière|visiera|wangenpolster|cheek ?pad|\bliner\b|spare|ersatz/.test(
    // "Pinlock inklusive" у назві шолома не робить його запчастиною
    n.replace(/(with|inkl\.?|incl\.?|\+) ?pinlock/g, ""),
  );
  return secondGen && carbon && !excluded;
}
