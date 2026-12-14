// Screen-space volumetric light scattering (crepuscular god rays) & lake reflection pass.
// Uses the painted landscape (`scene`) and a sky/mountain/tree/cloud occlusion mask (`mask`)
// to cast soft, atmospheric volumetric sunbeams and moonlight shafts across the valley and lake.
const fragment = `
precision highp float;
uniform sampler2D scene;
uniform sampler2D mask;
uniform vec2 light;
uniform float time, strength, rayStrength, night, rain;
const vec2 size = vec2(320., 180.);

float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}

// Ordered 4x4 Bayer dither (stable in pixel art, zero random static grain)
float bayer4(vec2 p){
  vec2 f=floor(mod(p,4.));
  vec2 a=floor(f*.5);
  vec2 b=mod(f,2.);
  float hi=mod(b.x+b.y,2.)*2.+b.y;
  float lo=mod(a.x+a.y,2.)*2.+a.y;
  return (hi*4.+lo+.5)/16.;
}

void main(){
  vec2 p=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y);
  vec3 color=texture2D(scene,p/size).rgb;

  // Color temperature shifts smoothly from rich sunlit gold to deep golden-hour amber and cool moonlight
  float low=smoothstep(22.,86.,light.y);
  vec3 dayTint=mix(vec3(1.,.89,.64),vec3(1.,.56,.24),low);
  vec3 moonTint=vec3(.48,.76,1.);
  vec3 tint=mix(dayTint,moonTint,night);

  float depth=p.y-104.;
  vec2 delta=p-light;
  float dist=length(delta);

  // --- 1. Water Reflection & Specular Glitter Path (below horizon) ---
  if(depth>=0.){
    float d=depth/76.;
    float row=hash(vec2(floor(p.y),0.));
    float waves=sin(p.x*.13+depth*.72+time*1.6+row*9.)+
                .56*sin(p.x*.31-depth*1.8-time*1.23)+.23*sin(p.x*.6+time*3.);
    float roughness=(.3+smoothstep(0.,30.,depth)*2.8)*(1.+rain*.8);
    vec2 mirror=vec2(p.x+roughness*waves,103.5-depth*1.38+roughness*(waves+row*3.-1.5));
    mirror.y=clamp(mirror.y,.5,103.5);
    vec3 reflection=texture2D(scene,mirror/size).rgb;
    float fresnel=mix(.83,.12,smoothstep(.0,1.,d));
    color=mix(color,reflection*vec3(.93,1.,1.04),fresnel*(1.-rain*.45));
    float path=exp(-abs(delta.x+waves*(2.+d*6.))/(4.+d*16.));
    float glitter=smoothstep(.4,1.35,waves+row*.44);
    color+=tint*strength*path*(.24+glitter*1.55)*(1.-d*.65);
    color+=vec3(.55,.94,1.)*smoothstep(1.35,1.73,waves)*(.13-.08*night);
    // Preserve tiny reflected stars, aurora, and lantern lights at grazing angles
    color+=reflection*night*smoothstep(.36,.88,max(reflection.g,reflection.b))*.55;
  }

  // --- 2. Volumetric Atmospheric God Rays (RDR2-style occluded crepuscular scattering) ---
  // Marches from the sun/moon through the mountain, pine-treeline, and cloud occlusion mask
  // so broad soft misty shafts pour through mountain passes, clouds, and far valleys onto the lake.
  if(rayStrength>0.01){
    float dither=bayer4(p);
    float totalDist=max(dist,1.);
    float stepLen=totalDist/40.;
    float beam=1.;
    float scatter=0.;

    for(int i=0;i<40;i++){
      float u=(float(i)+dither)/40.;
      vec2 sp=mix(light,p,u);
      vec2 uv=clamp(sp/size,vec2(.002),vec2(.998));
      float vis=texture2D(mask,uv).r;
      // Only occlude above the shoreline and outside the tiny immediate sun disc
      float occ=(1.-vis)*smoothstep(3.,10.,u*totalDist)*step(sp.y,104.5);
      beam*=exp(-occ*stepLen*.11);
      // Valley mist density peaks near mountain foothills & treeline for authentic aerial depth
      float mist=.38+1.02*exp(-pow((sp.y-85.)/38.,2.));
      float falloff=exp(-u*totalDist*.0032);
      scatter+=beam*mist*falloff;
    }
    scatter/=40.;

    // Pure smooth Mie forward-scattering aura around the sun/moon (zero radial spoke lines)
    float sunOpen=texture2D(mask,clamp(light/size,vec2(.002),vec2(.998))).r;
    float aura=(.20*exp(-dist*.036)+.08*exp(-dist*.011))*(.45+.55*sunOpen);

    // Extra luminous depth where sunlit mist washes across distant mountains, pine ridges & valleys
    float pixelMask=texture2D(mask,p/size).r;
    float valleyBoost=mix(1.48,.76,pixelMask)*exp(-pow((p.y-82.)/50.,2.));

    // Smooth continuation from sky & mountains across the distant misty lake (no hard cut at y=104)
    float spatialEnv=depth<0.?1.:smoothstep(74.,-6.,depth)*.70;

    // Higher-opacity pure occluded volumetric god rays (shaped solely by mountains, pines & clouds)
    float volShaft=pow(clamp(scatter*1.38,0.,1.35),1.22)*(.46+.54*valleyBoost);
    float totalLight=rayStrength*spatialEnv*(aura+volShaft*.78);

    // Balanced highlight rolloff: dramatic golden volumetric shafts across valleys without clipping snow
    vec3 rayCol=mix(tint,vec3(1.,.80,.48),.30*(1.-night));
    color+=rayCol*totalLight*(1.-color*.56);

    // Subtle warm horizon scatter glow during daylight / golden hour
    if(depth<8.){
      float horizGlow=exp(-abs(depth+14.)*.095)*(.07+.07*low)*(1.-night)*(1.-rain*.7);
      color+=vec3(1.,.60,.30)*horizGlow*(1.-color*.62);
    }
  }

  color*=1.04-.20*pow(abs(p.x/160.-1.),3.);
  gl_FragColor=vec4(clamp(color,0.,1.),1.);
}`;

export function createLakeShader() {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 180;
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false });
  if (!gl) return;
  const program = gl.createProgram();
  if (!program) return;
  for (const [kind, src] of [
    [gl.VERTEX_SHADER, "attribute vec2 pos; void main(){gl_Position=vec4(pos,0.,1.);}"],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind);
    if (!shader) return;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("Lake shader unavailable", gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, "pos");
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

  const makeTex = (unit: number, filter: number) => {
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, k, filter);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    return tex;
  };

  // Crisp nearest sampling for pixel-art scene; linear sampling for smooth volumetric penumbras
  const sceneTex = makeTex(0, gl.NEAREST);
  const maskTex = makeTex(1, gl.LINEAR);

  const loc = (key: string) => gl.getUniformLocation(program, key);
  gl.uniform1i(loc("scene"), 0);
  gl.uniform1i(loc("mask"), 1);

  const time = loc("time"),
    light = loc("light"),
    strength = loc("strength"),
    rayStrength = loc("rayStrength"),
    night = loc("night"),
    rain = loc("rain");

  return {
    draw(
      ctx: CanvasRenderingContext2D,
      maskCanvas: HTMLCanvasElement,
      t: number,
      x: number,
      y: number,
      waterPower: number,
      volumetricPower: number,
      dark: number,
      wet: number,
    ) {
      if (gl.isContextLost()) return;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sceneTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, maskTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, maskCanvas);
      gl.uniform1f(time, t);
      gl.uniform2f(light, x, y);
      gl.uniform1f(strength, waterPower);
      gl.uniform1f(rayStrength, volumetricPower);
      gl.uniform1f(night, dark);
      gl.uniform1f(rain, wet);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      ctx.drawImage(canvas, 0, 0);
    },
    dispose() {
      gl.deleteTexture(sceneTex);
      gl.deleteTexture(maskTex);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
