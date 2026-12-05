import"./vasu-CcU4AP_d.js";const L=`
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`,R=`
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
`;function x(a,e,t){const r=a.createShader(e);return r?(a.shaderSource(r,t),a.compileShader(r),a.getShaderParameter(r,a.COMPILE_STATUS)?r:(console.warn("Modern sunlight shader error:",a.getShaderInfoLog(r)),a.deleteShader(r),null)):null}function F(){const a=new Date;return a.getHours()+a.getMinutes()/60+a.getSeconds()/3600}function g(a){const e=(a%24+24)%24;if(e>=5.25&&e<=6.75){const t=(e-5.25)/1.5;return 1-t*t*(3-2*t)}if(e>6.75&&e<18)return 0;if(e>=18&&e<=19.5){const t=(e-18)/1.5;return t*t*(3-2*t)}return 1}function N(a,e){const t=(a%24+24)%24,r=Math.min(1,Math.max(0,(t-6)/12.5))*2-1,c=t<6?t+24:t,n=Math.min(1,Math.max(0,(c-18.5)/11.5))*2-1;return r*(1-e)+n*e}function P(a){const e=(a%24+24)%24,t=String(Math.floor(e)).padStart(2,"0"),r=String(Math.floor(e%1*60)).padStart(2,"0");return`${t}:${r}`}function T(){const a=new URLSearchParams(window.location.search).get("hour");if(a!==null){const e=Number.parseFloat(a);if(Number.isFinite(e))return(e%24+24)%24}return F()}const A=new URLSearchParams(window.location.search).has("hour"),o={playing:!1,paused:A,hour:T()};let f=()=>{};function E(){window.dispatchEvent(new CustomEvent("vasu:sun-state",{detail:{...o}})),f()}function C(){!o.playing&&!o.paused?(o.hour=7,o.playing=!0,o.paused=!1):o.playing?(o.playing=!1,o.paused=!0):(o.playing=!0,o.paused=!1),E()}function M(){const a=g(o.hour)>.5;o.hour=a?9.25:21.5,o.playing=!1,o.paused=!0,E()}function H(){const a=document.createElement("canvas");a.id="sunlight-canvas",a.setAttribute("aria-hidden","true");const e=a.getContext("webgl",{alpha:!1,antialias:!1,powerPreference:"low-power"});let t=null,r=null,c=null,n=null,l=null;if(e){const s=x(e,e.VERTEX_SHADER,L),p=x(e,e.FRAGMENT_SHADER,R);if(s&&p&&(t=e.createProgram(),t))if(e.attachShader(t,s),e.attachShader(t,p),e.linkProgram(t),e.getProgramParameter(t,e.LINK_STATUS)){e.useProgram(t);const d=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,d),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),e.STATIC_DRAW);const m=e.getAttribLocation(t,"aPos");e.enableVertexAttribArray(m),e.vertexAttribPointer(m,2,e.FLOAT,!1,0,0),r=e.getUniformLocation(t,"uRes"),c=e.getUniformLocation(t,"uHour"),n=e.getUniformLocation(t,"uDark"),l=e.getUniformLocation(t,"uScroll")}else t=null}e&&t&&document.body.prepend(a);let u=0,i=g(o.hour),h=null,v=performance.now();const y=document.documentElement,D=()=>{const s=N(o.hour,i),p=Math.cos(s*Math.PI*.5),d=s*18,m=18+(1-p)*10,S=i>.5;y.style.setProperty("--sun-dark",i.toFixed(4)),y.style.setProperty("--sun-shadow-x",`${d.toFixed(1)}px`),y.style.setProperty("--sun-shadow-y",`${m.toFixed(1)}px`),y.classList.toggle("is-dark-sunlight",S),document.body.classList.toggle("is-dark-sunlight",S),e&&t&&(e.uniform2f(r,a.width,a.height),e.uniform1f(c,o.hour),e.uniform1f(n,i),e.uniform1f(l,u),e.drawArrays(e.TRIANGLE_STRIP,0,4),a.classList.contains("is-ready")||a.classList.add("is-ready"))},w=s=>{h=null;const p=Math.min(.1,(s-v)*.001);v=s,o.playing?(o.hour=(o.hour+p*1.333)%24,window.dispatchEvent(new CustomEvent("vasu:sun-state",{detail:{...o}}))):o.paused||(o.hour=F());const d=g(o.hour),m=d-i;Math.abs(m)<.002?i=d:i+=m*.14,D(),(o.playing||Math.abs(d-i)>=.002)&&(h=requestAnimationFrame(w))};f=()=>{h===null&&(v=performance.now(),h=requestAnimationFrame(w))};const b=()=>{const s=Math.min(window.devicePixelRatio||1,1.5);a.width=Math.floor(window.innerWidth*s),a.height=Math.floor(window.innerHeight*s),e&&e.viewport(0,0,a.width,a.height),f()},k=()=>{const s=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);u=Math.min(1,Math.max(0,window.scrollY/s)),f()};window.addEventListener("resize",b,{passive:!0}),window.addEventListener("scroll",k,{passive:!0}),window.setInterval(()=>{!o.playing&&!o.paused&&f()},3e4),b(),k()}function G(){const a=document.createElement("div");a.className="vasu-floating-actions";const e=document.createElement("button");e.type="button",e.className="vasu-float-pill",e.setAttribute("aria-label","Switch Day and Night"),e.title="Day / Night (D)",e.textContent=g(o.hour)>.5?"☀ Day":"☾ Night",e.addEventListener("click",M);const t=document.createElement("button");t.type="button",t.className="vasu-float-pill",t.setAttribute("aria-label","Play 24-hour sun timelapse"),t.title="Play Day (P)",t.setAttribute("aria-pressed","false"),t.textContent=A?`▶ ${P(o.hour)}`:"▶ Play Day",t.addEventListener("click",C),window.addEventListener("vasu:sun-state",n=>{const{playing:l,paused:u,hour:i}=n.detail;t.setAttribute("aria-pressed",String(l));const h=P(i);t.textContent=l?`⏸ ${h}`:u?`▶ ${h}`:"▶ Play Day",e.textContent=g(i)>.5?"☀ Day":"☾ Night"}),window.addEventListener("keydown",n=>{var u;const l=(u=n.target)==null?void 0:u.tagName;l==="INPUT"||l==="TEXTAREA"||n.metaKey||n.ctrlKey||n.altKey||(n.key==="p"||n.key==="P"?(n.preventDefault(),C()):(n.key==="d"||n.key==="D")&&(n.preventDefault(),M()))});const r=document.createElement("button");r.type="button",r.className="vasu-scroll-top",r.setAttribute("aria-label","Jump back to top"),r.textContent="↑ Top",r.addEventListener("click",()=>{window.scrollTo({top:0,behavior:"smooth"})}),a.append(e,t,r),document.body.append(a);const c=()=>{r.classList.toggle("is-visible",window.scrollY>240)};window.addEventListener("scroll",c,{passive:!0}),c()}const q=a=>{const e=globalThis.requestIdleCallback;typeof e=="function"?e(a,{timeout:200}):globalThis.setTimeout(a,0)};G();q(H);
