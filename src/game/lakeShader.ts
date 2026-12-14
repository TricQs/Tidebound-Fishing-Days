// Screen-space lake pass. Sample the painted landscape before drawing interactive sprites.
const fragment = `
precision highp float;
uniform sampler2D scene;
uniform vec2 light;
uniform float time, strength, night, rain;
const vec2 size = vec2(320.,180.);
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y);
  vec3 color=texture2D(scene,p/size).rgb;
  vec3 tint=mix(vec3(1.,.65,.29),vec3(.5,.8,1.),night);
  float depth=p.y-104.;
  vec2 delta=p-light;
  float dist=length(delta);
  if(depth<0.){
    float a=atan(delta.y,delta.x);
    float shafts=pow(.5+.5*sin(a*19.+.4*sin(time*.25)+sin(a*7.)),4.);
    shafts+=.45*pow(.5+.5*sin(a*51.-time*.13),6.);
    float haze=exp(-dist*.023);
    color+=tint*strength*(.47*haze+.195*exp(-dist*.007)*shafts*smoothstep(0.,18.,delta.y));
    color+=vec3(1.,.53,.24)*exp(-abs(depth+18.)*.10)*.10*(1.-night);
  }else{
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
    color+=tint*strength*path*(.22+glitter*1.6)*(1.-d*.65);
    color+=vec3(.55,.94,1.)*smoothstep(1.35,1.73,waves)*(.13-.08*night);
    // Preserve tiny reflected stars and lights at grazing angles.
    color+=reflection*night*smoothstep(.38,.9,reflection.b)*.6;
  }
  color*=1.05-.23*pow(abs(p.x/160.-1.),3.);
  gl_FragColor=vec4(color,1.);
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
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  const loc = (key: string) => gl.getUniformLocation(program, key);
  const time = loc("time"),
    light = loc("light"),
    strength = loc("strength"),
    night = loc("night"),
    rain = loc("rain");
  return {
    draw(
      ctx: CanvasRenderingContext2D,
      t: number,
      x: number,
      y: number,
      power: number,
      dark: number,
      wet: number,
    ) {
      if (gl.isContextLost()) return;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas);
      gl.uniform1f(time, t);
      gl.uniform2f(light, x, y);
      gl.uniform1f(strength, power);
      gl.uniform1f(night, dark);
      gl.uniform1f(rain, wet);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      ctx.drawImage(canvas, 0, 0);
    },
    dispose() {
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
