import flagsmith from '@flagsmith/flagsmith';

const FEATURE = 'typed_flag' as const;
const fontSize: number = flagsmith.getValue('font_size', { fallback: 12 });
const payload = flagsmith.getValue('json_config', { json: true });
const enabled: boolean = flagsmith.hasFeature(FEATURE);
const dynamic: string = flagsmith.getValue(makeKey());

export { fontSize, payload, enabled, dynamic };
