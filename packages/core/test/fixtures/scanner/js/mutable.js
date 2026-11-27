import flagsmith from '@flagsmith/flagsmith';

const CONST_FLAG = 'const_flag';
let mutableFlag = 'let_initial';
var varFlag = 'var_initial';
let reassigned = 'before_reassign';
reassigned = 'after_reassign';

function outer() {
  const shadowed = 'outer_shadow';
  function inner(shadowed) {
    flagsmith.hasFeature(shadowed);
    flagsmith.hasFeature(CONST_FLAG);
    flagsmith.hasFeature(mutableFlag);
    flagsmith.hasFeature(varFlag);
    flagsmith.hasFeature(reassigned);
  }
  inner();
}

flagsmith.hasFeature(CONST_FLAG);
flagsmith.hasFeature(mutableFlag);
flagsmith.hasFeature(varFlag);
flagsmith.hasFeature(reassigned);
