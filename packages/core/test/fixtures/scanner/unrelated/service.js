const service = { hasFeature(name) { return name === 'x'; } };
const text = 'flagsmith.getValue("not_a_reference")';
export const value = service.hasFeature('unrelated_service_flag');
