// Generated from brand.json by npm run rebrand. Edit brand.json, not this file.
window.BRAND={"name":"Starfighter","slug":"starfighter","tagline":"Software Factory","former":["kokoro","warpspeed"]};
try{for(const old of BRAND.former)for(const k of Object.keys(localStorage))if(k.startsWith(old+'-')){const now=BRAND.slug+k.slice(old.length);if(localStorage.getItem(now)==null)localStorage.setItem(now,localStorage.getItem(k));}}catch{}
