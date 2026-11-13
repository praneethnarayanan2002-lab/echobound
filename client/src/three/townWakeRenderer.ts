import { WAKE_BEATS as W } from '../shared/townWake';
import { createDoorMask, createPeopleMask } from './townWakeArtwork';

export type WakeScene = 'town' | 'street';
const VERT = `attribute vec2 p; varying vec2 v; void main(){ v=p*.5+.5; v.y=1.-v.y; gl_Position=vec4(p,0.,1.); }`;
const FRAG = `
precision highp float;
varying vec2 v;
uniform sampler2D uDark,uOpen,uPeople,uDoors,uMasks;
uniform vec2 uCanvas;
uniform float uBeat,uStreet,uStill,uSoft,uGroups;
uniform vec4 uPeopleAt;
uniform vec2 uDoorsAt;
uniform float uLightAt,uStart,uEnd;
float ease(float a,float b,float t){return smoothstep(a,b,t);}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
// Find the closest stretch of street, and when the travelling light reaches it.
void route(vec2 uv,vec3 a,vec3 b,inout float arrival,inout float ribbon){
 vec2 aspect=vec2(1.7777778,1.); vec2 pa=uv*aspect-a.xy*aspect,ba=(b.xy-a.xy)*aspect;
 float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); float d=length(pa-ba*h);
 float at=mix(a.z,b.z,h); arrival=min(arrival,at+d*1.7);
 float pulse=exp(-pow((uBeat-at)/.32,2.));
 ribbon=max(ribbon,(exp(-d*180.)*.18+exp(-d*46.)*.09)*pulse);
}
vec3 warmDoor(vec3 c){return c*vec3(1.22,1.09,.83)+vec3(.12,.055,.005);}
float doorMask(vec2 uv,int id){vec4 m=texture2D(uDoors,uv);return id==0?m.r:m.g;}
vec3 door(vec3 col,vec2 uv,int id,float t){
 float p=ease(t,t+1.8,uBeat); if(uStill>.5)p=ease(t,t+.5,uBeat);
 float original=doorMask(uv,id);
 // Uncover the warm interior, while the two wooden leaves turn about fixed hinges.
 vec3 open=texture2D(uOpen,uv).rgb;
 col=mix(col,open,original*ease(0.,.12,p));
 float left=id==0?.065:.442, right=id==0?.236:.495;
 float middle=(left+right)*.5;
 float hinge=uv.x<middle?left:right;
 float width=mix(1.,.12,sin(p*1.5707963));
 vec2 sampleUV=vec2(hinge+(uv.x-hinge)/width,uv.y);
 float halfLeaf=uv.x<middle ? 1.-step(middle,sampleUV.x) : step(middle,sampleUV.x);
 float leaf=doorMask(sampleUV,id)*halfLeaf*(1.-ease(.64,1.,p));
 vec3 wood=warmDoor(texture2D(uDark,sampleUV).rgb)*(1.-p*.22);
 col=mix(col,wood,leaf*ease(t-.25,t,uBeat));
 // Low light spilling over the wet paving, rather than a full-screen flash.
 vec2 foot=vec2((left+right)*.5,id==0?.85:.77);
 vec2 ground=(uv-foot)/vec2(.12,.13);
 float pool=exp(-dot(ground,ground)*2.)*ease(t,t+.8,uBeat)*(1.-ease(t+2.,t+4.,uBeat));
 col+=vec3(.18,.105,.025)*pool*(1.-uSoft*.65);
 return col;
}
vec3 person(vec3 col,vec2 uv,float id,float at,vec2 anchor,vec2 travel){
 float p=ease(at,at+2.,uBeat);
 float alpha=ease(at,at+.65,uBeat);
 if(uStill>.5){p=1.;alpha=ease(at,at+.6,uBeat);}
 float scale=mix(.976,1.,p);
 vec2 offset=travel*(1.-p);
 offset.y-=sin(p*3.14159265)*.002;
 vec2 q=(uv-anchor-offset)/scale+anchor;
 vec4 mask=texture2D(uMasks,q);
 // Nearest identity sampling; alpha feathers only the silhouette boundary.
 float selected=1.-step(.08,abs(mask.r-id));
 float coverage=mask.a*selected*alpha;
 vec3 painted=texture2D(uPeople,q).rgb;
 return mix(col,painted,coverage);
}
void main(){
 float ca=uCanvas.x/uCanvas.y,ia=1.7777778;
 vec2 uv=v;
 if(ca>ia)uv.y=(uv.y-.5)*(ia/ca)+.5;else uv.x=(uv.x-.5)*(ca/ia)+.5;
 // A very slow, clock-driven push. No camera motion in reduced-motion mode.
 float push=uStreet*.014*ease(uStart,uEnd,uBeat)*(1.-uStill);
 uv=(uv-vec2(.5,.56))/(1.+push)+vec2(.5,.56);
 vec3 dark=texture2D(uDark,uv).rgb,lit=texture2D(uOpen,uv).rgb;
 float arrival=100.,ribbon=0.;
 if(uStreet>.5){
  route(uv,vec3(.87,.25,uLightAt),vec3(.84,.5,uLightAt+.35),arrival,ribbon);
  route(uv,vec3(.84,.5,uLightAt+.35),vec3(.70,.70,uLightAt+.8),arrival,ribbon);
  route(uv,vec3(.70,.70,uLightAt+.8),vec3(.43,.96,uLightAt+1.5),arrival,ribbon);
  route(uv,vec3(.70,.70,uLightAt+.8),vec3(.47,.77,uLightAt+1.2),arrival,ribbon);
  route(uv,vec3(.47,.77,uLightAt+1.2),vec3(.15,.88,uLightAt+1.55),arrival,ribbon);
  vec4 doors=texture2D(uDoors,uv);
  // Hide the painted open leaves (including their tips outside the aperture) until their hinges move.
  float nearLeaf=doors.b*(1.-step(.3,uv.x))*(1.-ease(uDoorsAt.x,uDoorsAt.x+1.8,uBeat));
  float farLeaf=doors.b*step(.3,uv.x)*(1.-ease(uDoorsAt.y,uDoorsAt.y+1.8,uBeat));
  lit=mix(lit,warmDoor(dark),max(max(doors.r,doors.g),max(nearLeaf,farLeaf)));
 }else{
  route(uv,vec3(.752,.19,uLightAt),vec3(.72,.275,uLightAt+.3),arrival,ribbon);
  route(uv,vec3(.72,.275,uLightAt+.3),vec3(.47,.35,uLightAt+.8),arrival,ribbon);
  route(uv,vec3(.47,.35,uLightAt+.8),vec3(.21,.425,uLightAt+1.4),arrival,ribbon);
  route(uv,vec3(.72,.275,uLightAt+.3),vec3(.82,.59,uLightAt+1.1),arrival,ribbon);
  route(uv,vec3(.82,.59,uLightAt+1.1),vec3(.63,.66,uLightAt+1.6),arrival,ribbon);
  route(uv,vec3(.21,.425,uLightAt+1.4),vec3(.035,.64,uLightAt+2.1),arrival,ribbon);
 }
 // Remix: no light from the silent bell. Windows come on in small groups all over, as if Lumen is
 // learning the words, and no ribbon runs between them.
 if(uGroups>.5){arrival=uLightAt+.2+hash(floor(uv*vec2(9.,6.))+uStreet*7.)*2.3;ribbon=0.;}
 float warmth=ease(.02,.22,lit.r-lit.b)*ease(.42,.8,lit.r);
 float since=uBeat-arrival;
 float windowDelay=hash(floor(uv*vec2(96.,54.)))*.22;
 float light=mix(ease(0.,.95,since),ease(.03,.25,since-windowDelay),warmth);
 // Finish on the original painting before the existing film takes over.
 if(uStreet<.5)light=max(light,ease(3.7,4.6,uBeat));
 if(uStill>.5)light=ease(uLightAt,uLightAt+.7,uBeat);
 vec3 col=mix(dark,lit,light);
 col+=vec3(1.,.72,.32)*ribbon*(1.-uStill)*(1.-uSoft*.75);
 // Warm bloom belongs to the lamps already painted into this world.
 float lampWake=exp(-pow((since-.2)/.3,2.))*warmth;
 col+=vec3(.11,.065,.012)*lampWake*(1.-uStill)*(1.-uSoft*.6);
 if(uStreet>.5){
  col=door(col,uv,0,uDoorsAt.x); col=door(col,uv,1,uDoorsAt.y);
  // Background neighbours appear first in compositing, keeping foreground silhouettes intact.
  col=person(col,uv,.753,uPeopleAt.z,vec2(.50,.85),vec2(-.009,-.01));
  col=person(col,uv,1.,uPeopleAt.w,vec2(.63,.85),vec2(-.01,-.008));
  col=person(col,uv,.502,uPeopleAt.y,vec2(.35,.9),vec2(-.012,-.009));
  col=person(col,uv,.251,uPeopleAt.x,vec2(.18,.9),vec2(-.013,-.012));
  // Resolve to the exact original artwork: no cutout seams or altered faces in the final hold.
  float settled=ease(uPeopleAt.w+2.,uPeopleAt.w+3.,uBeat);
  col=mix(col,texture2D(uPeople,uv).rgb,settled);
 }
 gl_FragColor=vec4(col,1.);
}`;

/** The next animation frame (or a short timer where frames are throttled). Setup work is spread one step per frame. */
const nextFrame = () => new Promise<void>((resolve) => {
  let done = false;
  const go = () => { if (!done) { done = true; resolve(); } };
  requestAnimationFrame(go);
  window.setTimeout(go, 50);
});

function picture(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => { void img.decode().catch(() => {}).then(() => resolve(img)); };
    img.onerror = () => reject(new Error(`Could not load town artwork: ${url}`));
    img.src = url;
  });
}

/** One bounded-resolution pass. All movements sample the song's beat, including after pause/resize. */
export class TownWakeRenderer {
  private gl: WebGLRenderingContext;
  private program: WebGLProgram;
  private shaders: WebGLShader[] = [];
  private textures: WebGLTexture[] = [];
  private buffer: WebGLBuffer | null = null;
  private uniforms = new Map<string, WebGLUniformLocation | null>();
  private dead = false;
  private lastBeat = NaN;
  private ready = false;
  private canvas: HTMLCanvasElement;
  readonly loaded: Promise<void>;

  constructor(canvas: HTMLCanvasElement, scene: WakeScene, still = false, soft = false, groups = false) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl;
    this.program = gl.createProgram()!;
    try {
      // Compile and link without asking whether it worked: asking makes the page wait for the graphics card.
      // The answer is read later, once the driver says it is done (see `setup`).
      for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
        const shader = gl.createShader(type)!; this.shaders.push(shader);
        gl.shaderSource(shader, source); gl.compileShader(shader);
        gl.attachShader(this.program, shader);
      }
      gl.linkProgram(this.program);
      this.loaded = this.setup(scene, still, soft, groups);
    } catch (error) { this.dispose(); throw error; }
  }

  /**
   * Everything after compiling, spread over frames so no single frame does much: wait for the link,
   * then load the pictures, then send them to the graphics card one per frame, then the masks.
   */
  private async setup(scene: WakeScene, still: boolean, soft: boolean, groups: boolean): Promise<void> {
    const gl = this.gl;
    const parallel = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
    if (parallel) while (!this.dead && !gl.getProgramParameter(this.program, parallel.COMPLETION_STATUS_KHR)) await nextFrame();
    if (this.dead) return;
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(this.program) || this.shaders.map((s) => gl.getShaderInfoLog(s)).join(' ');
      throw new Error(log || 'Program failed');
    }
    {
      gl.useProgram(this.program);
      this.buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
      const attr = gl.getAttribLocation(this.program, 'p'); gl.enableVertexAttribArray(attr); gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(this.u('uStreet'), scene === 'street' ? 1 : 0);
      gl.uniform1f(this.u('uStill'), +still); gl.uniform1f(this.u('uSoft'), +soft); gl.uniform1f(this.u('uGroups'), +groups);
      gl.uniform1f(this.u('uLightAt'), scene === 'street' ? W.streetLight : W.townLight);
      gl.uniform1f(this.u('uStart'), scene === 'street' ? W.street : W.town);
      gl.uniform1f(this.u('uEnd'), W.end);
      gl.uniform2f(this.u('uDoorsAt'), ...W.doors);
      gl.uniform4f(this.u('uPeopleAt'), ...W.people);
      const urls = scene === 'street'
        ? ['/art/scene-street-closed.webp', '/art/scene-street-doors.webp', '/art/scene-townsfolk.webp']
        : ['/art/scene-town-dark.webp', '/art/scene-town-lit.webp', '/art/scene-town-lit.webp'];
      const images = await Promise.all(urls.map(picture));
      // One picture per frame. The town's lit picture is listed twice: it is sent once and bound twice.
      const sent = new Map<HTMLImageElement | string, WebGLTexture>();
      for (const [unit, img] of images.entries()) {
        await nextFrame(); if (this.dead) return;
        const key = urls[unit];
        const again = sent.get(key);
        if (again) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, again); }
        else sent.set(key, this.texture(unit, img));
      }
      await nextFrame(); if (this.dead) return;
      this.texture(3, createDoorMask());
      await nextFrame(); if (this.dead) return;
      this.texture(4, createPeopleMask(), true);
      ['uDark','uOpen','uPeople','uDoors','uMasks'].forEach((name, unit) => gl.uniform1i(this.u(name), unit));
      this.ready = true;
      await nextFrame(); if (this.dead) return;
      this.draw(-10);
    }
  }
  private u(name: string) {
    if (!this.uniforms.has(name)) this.uniforms.set(name, this.gl.getUniformLocation(this.program, name));
    return this.uniforms.get(name)!;
  }
  private texture(unit: number, source: TexImageSource, nearest = false) {
    const gl = this.gl, texture = gl.createTexture()!; this.textures.push(texture);
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }
  draw(beat: number) {
    if (this.dead || !this.ready) return;
    const { canvas, gl } = this;
    const scale = Math.min(devicePixelRatio || 1, 1.5, 1600 / Math.max(1, canvas.clientWidth, canvas.clientHeight));
    const w = Math.max(2, Math.round(canvas.clientWidth * scale)), h = Math.max(2, Math.round(canvas.clientHeight * scale));
    const resized = canvas.width !== w || canvas.height !== h;
    const t = Math.min(beat, W.end);
    if (!resized && t === this.lastBeat) return;
    this.lastBeat = t;
    if (resized) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h); gl.uniform2f(this.u('uCanvas'), w, h); gl.uniform1f(this.u('uBeat'), t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  dispose() {
    this.dead = true;
    this.textures.forEach(t => this.gl.deleteTexture(t));
    this.shaders.forEach(s => this.gl.deleteShader(s));
    this.gl.deleteBuffer(this.buffer); this.gl.deleteProgram(this.program);
  }
}
