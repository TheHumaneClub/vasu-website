(function(){const e=document.createElement("link").relList;if(e&&e.supports&&e.supports("modulepreload"))return;for(const n of document.querySelectorAll('link[rel="modulepreload"]'))r(n);new MutationObserver(n=>{for(const s of n)if(s.type==="childList")for(const i of s.addedNodes)i.tagName==="LINK"&&i.rel==="modulepreload"&&r(i)}).observe(document,{childList:!0,subtree:!0});function a(n){const s={};return n.integrity&&(s.integrity=n.integrity),n.referrerPolicy&&(s.referrerPolicy=n.referrerPolicy),n.crossOrigin==="use-credentials"?s.credentials="include":n.crossOrigin==="anonymous"?s.credentials="omit":s.credentials="same-origin",s}function r(n){if(n.ep)return;n.ep=!0;const s=a(n);fetch(n.href,s)}})();const R=`
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`,N=`
precision highp float;

varying vec2 vUv;
uniform vec2 uRes;
uniform float uHour;   // 0.0 .. 24.0
uniform float uDark;   // 0.0 = pure white + fresh California sky squares, 1.0 = spatial Pacific midnight
uniform float uScroll; // gentle vertical parallax

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

// ---------------------------------------------------------------------------
// 24-Hour Solar / Lunar Arc
// ---------------------------------------------------------------------------
vec3 getSkyArc(float hour, float dark) {
  float dayPhase = clamp((hour - 6.0) / 12.5, 0.0, 1.0) * 2.0 - 1.0;
  float nightHour = hour < 6.0 ? hour + 24.0 : hour;
  float nightPhase = clamp((nightHour - 18.5) / 11.5, 0.0, 1.0) * 2.0 - 1.0;

  float phase = mix(dayPhase, nightPhase, dark);
  float elevNorm = cos(phase * 1.5707963);
  float afternoon = smoothstep(-0.15, 0.85, dayPhase);
  return vec3(phase, elevNorm, afternoon);
}

// ---------------------------------------------------------------------------
// Modern Spatial California Clear-Sky Window Light (Clean Matte Gallery Surface)
// Pure #FFFFFF reading space on the left + crisp, silky sky-blue window squares
// purposefully framing the product showcase on the right and moving over 24h.
// Returns vec3(skySquareMask [0..1], sashMullion [0..1], softAtmosphericGlow [0..1])
// ---------------------------------------------------------------------------
vec3 sampleModernSunlight(vec2 uv, float aspect, vec3 arc) {
  float phase = arc.x;      // -1 = Morning (East/Right), 0 = Noon, +1 = Afternoon (West/Left)
  float elevNorm = arc.y;

  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  p.y -= uScroll * 0.12;

  // Natural physical slant & elongation across the gallery wall
  float slant = phase * 0.38;
  float stretchY = mix(1.56, 1.0, elevNorm);

  // Purposefully staged toward the right product showcase so hero typography stays serene pure white
  float beamCenterX = (0.24 - phase * 0.28) * aspect;
  float wx = (p.x - beamCenterX) - p.y * slant;
  float wy = p.y / stretchY;

  // Ultra-clean optical penumbra: crisp near top architectural reveal, silky diffused below
  float penumbra = mix(0.044, 0.020, elevNorm) + (1.0 - uv.y) * 0.042;

  // Grand 2x2 architectural skylight / studio window aperture
  float halfW = mix(0.56, 0.70, elevNorm);
  float halfH = 0.58;
  float winX = 1.0 - smoothstep(halfW - penumbra * 1.4, halfW + penumbra * 1.4, abs(wx));
  float winY = 1.0 - smoothstep(halfH - penumbra * 1.6, halfH + penumbra * 1.6, abs(wy - 0.06));
  float windowOpen = clamp(winX * winY, 0.0, 1.0);

  // Calm hero typography protection (left upper hero stays 100% pure crisp white)
  float heroCopyMask = smoothstep(0.32, 0.56, uv.x) + smoothstep(0.44, 0.16, uv.y) * 0.85;
  windowOpen *= clamp(heroCopyMask, 0.0, 1.0);

  // Clean minimalist architectural mullion & transom bars (razor-clean geometry)
  float vMullion = 1.0 - smoothstep(0.014, 0.028 + penumbra * 0.45, abs(wx));
  float hTransom = 1.0 - smoothstep(0.012, 0.025 + penumbra * 0.45, abs(wy - 0.16));
  float sashBar  = clamp(max(vMullion, hTransom) * 0.92, 0.0, 1.0);

  // Broad, silky ambient sky glow gently radiating behind the frosted Liquid Glass cards
  float glowX = 1.0 - smoothstep(halfW * 0.7, halfW * 1.45, abs(wx));
  float glowY = 1.0 - smoothstep(halfH * 0.7, halfH * 1.45, abs(wy - 0.06));
  float ambientGlow = clamp(glowX * glowY * clamp(heroCopyMask, 0.0, 1.0), 0.0, 1.0);

  float skySquares = clamp(windowOpen * (1.0 - sashBar), 0.0, 1.0);
  float sashMask   = clamp(windowOpen * sashBar, 0.0, 1.0);
  return vec3(skySquares, sashMask, ambientGlow);
}

void main() {
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec3 arc = getSkyArc(uHour, uDark);
  float elevNorm = arc.y;
  float afternoon = arc.z;

  vec3 light = sampleModernSunlight(vUv, aspect, arc);
  float skySquares  = light.x;
  float sashMask    = light.y;
  float ambientGlow = light.z;

  // Vertical clear-sky luminance gradient inside the squares (brighter near horizon, crisper azure overhead)
  float skyGrad = smoothstep(0.0, 1.0, vUv.y);

  // Whisper-fine modern anti-banding micro-grain (ZERO dated fabric/linen crosshatch!)
  float grain = (hash21(gl_FragCoord.xy * 0.9) - 0.5);

  // -------------------------------------------------------------------------
  // LIGHT MODE: 2026 Spatial Minimalism — Pure #FFFFFF Matte Gallery Wall
  //             + Silky, Radiant California Clear-Sky Blue Window Squares
  // -------------------------------------------------------------------------
  vec3 pureWhite = vec3(1.000, 1.000, 1.000);

  // Crisp, airy, modern California sky blues (luminous azure overhead -> soft mist-blue below)
  vec3 morningPane   = mix(vec3(0.912, 0.962, 1.000), vec3(0.835, 0.925, 1.000), skyGrad);
  vec3 noonPane      = mix(vec3(0.898, 0.955, 1.000), vec3(0.815, 0.915, 1.000), skyGrad);
  vec3 afternoonPane = mix(vec3(0.926, 0.956, 0.998), vec3(0.855, 0.918, 0.996), skyGrad);
  vec3 skyPaneCol    = mix(mix(morningPane, afternoonPane, afternoon), noonPane, elevNorm * 0.72);

  // Whisper-soft atmospheric sky bloom right around the window edges
  vec3 lightCol = mix(pureWhite, vec3(0.962, 0.984, 1.000), ambientGlow * 0.45);
  // Crisp California sky squares
  lightCol = mix(lightCol, skyPaneCol, skySquares * mix(0.88, 1.0, elevNorm));
  // Clean pure #FFFFFF mullions slicing across the blue squares
  lightCol = mix(lightCol, pureWhite, sashMask);
  lightCol += grain * 0.0035;

  // -------------------------------------------------------------------------
  // DARK MODE: Deep Spatial Pacific Midnight (#050B16) + Luminous Sapphire Panes
  // -------------------------------------------------------------------------
  vec3 midnightBase = vec3(0.020, 0.043, 0.086); // #050B16 deep spatial sapphire
  vec3 moonGlow     = vec3(0.042, 0.088, 0.165);
  vec3 moonSquare   = mix(vec3(0.095, 0.195, 0.345), vec3(0.145, 0.275, 0.455), skyGrad);

  vec3 darkCol = mix(midnightBase, moonGlow, ambientGlow * 0.55);
  darkCol = mix(darkCol, moonSquare, skySquares * 0.92);
  darkCol = mix(darkCol, midnightBase, sashMask);
  darkCol += grain * 0.007;

  vec3 finalCol = mix(lightCol, darkCol, smoothstep(0.0, 1.0, uDark));
  gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
}
`;function P(t,e,a){const r=t.createShader(e);return r?(t.shaderSource(r,a),t.compileShader(r),t.getShaderParameter(r,t.COMPILE_STATUS)?r:(console.warn("Modern sunlight shader error:",t.getShaderInfoLog(r)),t.deleteShader(r),null)):null}function A(){const t=new Date;return t.getHours()+t.getMinutes()/60+t.getSeconds()/3600}function y(t){const e=(t%24+24)%24;if(e>=5.25&&e<=6.75){const a=(e-5.25)/1.5;return 1-a*a*(3-2*a)}if(e>6.75&&e<18)return 0;if(e>=18&&e<=19.5){const a=(e-18)/1.5;return a*a*(3-2*a)}return 1}function D(t,e){const a=(t%24+24)%24,r=Math.min(1,Math.max(0,(a-6)/12.5))*2-1,n=a<6?a+24:a,s=Math.min(1,Math.max(0,(n-18.5)/11.5))*2-1;return r*(1-e)+s*e}function x(t){const e=(t%24+24)%24,a=String(Math.floor(e)).padStart(2,"0"),r=String(Math.floor(e%1*60)).padStart(2,"0");return`${a}:${r}`}function T(){const t=new URLSearchParams(window.location.search).get("hour");if(t!==null){const e=Number.parseFloat(t);if(Number.isFinite(e))return(e%24+24)%24}return A()}const F=new URLSearchParams(window.location.search).has("hour"),o={playing:!1,paused:F,hour:T()};let g=()=>{};function E(){window.dispatchEvent(new CustomEvent("vasu:sun-state",{detail:{...o}})),g()}function C(){!o.playing&&!o.paused?(o.hour=7,o.playing=!0,o.paused=!1):o.playing?(o.playing=!1,o.paused=!0):(o.playing=!0,o.paused=!1),E()}function M(){const t=y(o.hour)>.5;o.hour=t?9.25:21.5,o.playing=!1,o.paused=!0,E()}function H(){const t=document.createElement("canvas");t.id="sunlight-canvas",t.setAttribute("aria-hidden","true");const e=t.getContext("webgl",{alpha:!1,antialias:!1,powerPreference:"low-power"});let a=null,r=null,n=null,s=null,i=null;if(e){const u=P(e,e.VERTEX_SHADER,R),f=P(e,e.FRAGMENT_SHADER,N);if(u&&f&&(a=e.createProgram(),a))if(e.attachShader(a,u),e.attachShader(a,f),e.linkProgram(a),e.getProgramParameter(a,e.LINK_STATUS)){e.useProgram(a);const d=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,d),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),e.STATIC_DRAW);const p=e.getAttribLocation(a,"aPos");e.enableVertexAttribArray(p),e.vertexAttribPointer(p,2,e.FLOAT,!1,0,0),r=e.getUniformLocation(a,"uRes"),n=e.getUniformLocation(a,"uHour"),s=e.getUniformLocation(a,"uDark"),i=e.getUniformLocation(a,"uScroll")}else a=null}e&&a&&document.body.prepend(t);let c=0,l=y(o.hour),h=null,m=performance.now();const v=document.documentElement,L=()=>{const u=D(o.hour,l),f=Math.cos(u*Math.PI*.5),d=u*18,p=18+(1-f)*10,S=l>.5;v.style.setProperty("--sun-dark",l.toFixed(4)),v.style.setProperty("--sun-shadow-x",`${d.toFixed(1)}px`),v.style.setProperty("--sun-shadow-y",`${p.toFixed(1)}px`),v.classList.toggle("is-dark-sunlight",S),document.body.classList.toggle("is-dark-sunlight",S),e&&a&&(e.uniform2f(r,t.width,t.height),e.uniform1f(n,o.hour),e.uniform1f(s,l),e.uniform1f(i,c),e.drawArrays(e.TRIANGLE_STRIP,0,4),t.classList.contains("is-ready")||t.classList.add("is-ready"))},w=u=>{h=null;const f=Math.min(.1,(u-m)*.001);m=u,o.playing?(o.hour=(o.hour+f*1.333)%24,window.dispatchEvent(new CustomEvent("vasu:sun-state",{detail:{...o}}))):o.paused||(o.hour=A());const d=y(o.hour),p=d-l;Math.abs(p)<.002?l=d:l+=p*.14,L(),(o.playing||Math.abs(d-l)>=.002)&&(h=requestAnimationFrame(w))};g=()=>{h===null&&(m=performance.now(),h=requestAnimationFrame(w))};const b=()=>{const u=Math.min(window.devicePixelRatio||1,1.5);t.width=Math.floor(window.innerWidth*u),t.height=Math.floor(window.innerHeight*u),e&&e.viewport(0,0,t.width,t.height),g()},k=()=>{const u=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);c=Math.min(1,Math.max(0,window.scrollY/u)),g()};window.addEventListener("resize",b,{passive:!0}),window.addEventListener("scroll",k,{passive:!0}),window.setInterval(()=>{!o.playing&&!o.paused&&g()},3e4),b(),k()}function G(){const t=document.createElement("div");t.className="vasu-floating-actions";const e=document.createElement("div");e.className="vasu-sun-group",e.setAttribute("role","group"),e.setAttribute("aria-label","Sunlight controls");const a=document.createElement("button");a.type="button",a.className="vasu-sun-group-btn vasu-sun-icon-btn",a.setAttribute("aria-label","Switch Day and Night"),a.title="Day / Night (D)",a.textContent=y(o.hour)>.5?"☀":"☾",a.addEventListener("click",M);const r=document.createElement("button");r.type="button",r.className="vasu-sun-group-btn",r.setAttribute("aria-label","Play 24-hour sun timelapse"),r.title="Play 24h timelapse (P)",r.setAttribute("aria-pressed","false"),r.textContent=F?`▶ ${x(o.hour)}`:"▶",r.addEventListener("click",C),window.addEventListener("vasu:sun-state",i=>{const{playing:c,paused:l,hour:h}=i.detail;r.setAttribute("aria-pressed",String(c));const m=x(h);r.textContent=c?`⏸ ${m}`:l?`▶ ${m}`:"▶",a.textContent=y(h)>.5?"☀":"☾"}),window.addEventListener("keydown",i=>{var l;const c=(l=i.target)==null?void 0:l.tagName;c==="INPUT"||c==="TEXTAREA"||i.metaKey||i.ctrlKey||i.altKey||(i.key==="p"||i.key==="P"?(i.preventDefault(),C()):(i.key==="d"||i.key==="D")&&(i.preventDefault(),M()))});const n=document.createElement("button");n.type="button",n.className="vasu-scroll-top",n.setAttribute("aria-label","Jump back to top"),n.textContent="↑ Top",n.addEventListener("click",()=>{window.scrollTo({top:0,behavior:"smooth"})}),e.append(a,r),t.append(e,n),document.body.append(t);const s=()=>{n.classList.toggle("is-visible",window.scrollY>240)};window.addEventListener("scroll",s,{passive:!0}),s()}const q=t=>{const e=globalThis.requestIdleCallback;typeof e=="function"?e(t,{timeout:200}):globalThis.setTimeout(t,0)};G();q(H);
