# Mobile discovery filters

The native filter modal reuses the website amenity keys/labels and booking method options. As on the website, tennis keeps its existing sections. Badminton and basketball show the standard eight amenities; futsal shows ten futsal amenities and adds canopy and dome/net environment choices. The amenity tooltip matches the website.

Selected amenities must all be confirmed present; unknown/absent values do not match. Booking methods and environments allow any selected value, intersected with the other filter groups. The existing website matching functions are reused by the home and nearby API filtering. Mobile list and nearby requests send these selections; favorites use the same list API.

Validation: mobile and web TypeScript, targeted ESLint, rendered filter-modal selection/apply/reset/tooltip tests, list/nearby request serialization and API filtering tests, four-sport navigation regressions passed. No device screenshots, real GPS, or store build were performed. No database changes or deployments.

Delivery requires both the updated web/API deployment and a new native app build. Until the API is deployed, the currently live API ignores the new amenity/method parameters and nearby canopy/dome choices. Ship the API before the new app version. No web or native build was run at the user's request.
