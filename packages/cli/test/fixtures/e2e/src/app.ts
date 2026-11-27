import flagsmith from '@flagsmith/flagsmith';

if (flagsmith.hasFeature('present_flag')) {}
if (flagsmith.hasFeature('missing_flag')) {}
if (flagsmith.hasFeature('archived_flag')) {}
if (flagsmith.hasFeature(dynamicName())) {}
const fontSize: number = flagsmith.getValue('font_size');
