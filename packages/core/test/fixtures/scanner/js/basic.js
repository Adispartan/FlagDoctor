import flagsmith from '@flagsmith/flagsmith';

const CHECKOUT_FLAG = 'constant_checkout';
const unrelated = { hasFeature(name) { return name; } };

// flagsmith.hasFeature('comment_only_flag')
const misleading = "flagsmith.getValue('string_only_flag')";

export function evaluate() {
  if (flagsmith.hasFeature('literal_checkout')) {
    return flagsmith.getValue('banner_size', { fallback: 12 });
  }
  if (flagsmith.hasFeature(CHECKOUT_FLAG)) {
    return flagsmith.hasFeature(buildName());
  }
  return unrelated.hasFeature('unrelated_call');
}
