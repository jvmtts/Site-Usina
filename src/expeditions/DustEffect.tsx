import { useEffect, useRef, useState } from 'react'

const VERT = `#version 300 es
in vec2 a; out vec2 v; void main(){ v=a*.5+.5; gl_Position=vec4(a,0.,1.); }`

// Poeira aprovada no protótipo: névoa rente ao chão, 3 camadas de grãos, tremor de calor e o cursor empurrando.
const HEAD = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D u_t0; uniform vec2 u_res, u_s0, u_mouse;
uniform float u_time, u_hover;
vec2 cover(vec2 uv, vec2 res, vec2 img){ float rs=res.x/res.y, ri=img.x/img.y;
  vec2 s = rs>ri ? vec2(1., ri/rs) : vec2(rs/ri, 1.); return (uv-.5)*s+.5; }
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;} vec2 mod289(vec2 x){return x-floor(x*(1./289.))*289.;}
vec3 permute(vec3 x){return mod289(((x*34.)+1.)*x);}
float snoise(vec2 v){ const vec4 C=vec4(.211324865405187,.366025403784439,-.577350269189626,.024390243902439);
  vec2 i=floor(v+dot(v,C.yy)); vec2 x0=v-i+dot(i,C.xx); vec2 i1=(x0.x>x0.y)?vec2(1.,0.):vec2(0.,1.);
  vec4 x12=x0.xyxy+C.xxzz; x12.xy-=i1; i=mod289(i);
  vec3 p=permute(permute(i.y+vec3(0.,i1.y,1.))+i.x+vec3(0.,i1.x,1.));
  vec3 m=max(.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.); m=m*m; m=m*m;
  vec3 x=2.*fract(p*C.www)-1.; vec3 h=abs(x)-.5; vec3 ox=floor(x+.5); vec3 a0=x-ox;
  m*=1.79284291400159-.85373472095314*(a0*a0+h*h);
  vec3 g; g.x=a0.x*x0.x+h.x*x0.y; g.yz=a0.yz*x12.xz+h.yz*x12.yw; return 130.*dot(m,g); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*snoise(p); p*=2.03; a*=.5; } return s; }
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float grain(vec2 c){ return hash(c+fract(u_time)*17.)-.5; }
`

const DUST = HEAD + `
void main(){
  float asp=u_res.x/u_res.y; vec2 p=v*vec2(asp,1.); float t=u_time;
  float ground=smoothstep(.55,.0,v.y);
  vec2 uv=cover(v,u_res,u_s0);
  uv.x+=snoise(vec2(v.y*38.,t*1.6))*.0018*ground;
  vec3 col=texture(u_t0,uv).rgb;
  vec2 m=u_mouse*vec2(asp,1.); vec2 dm=p-m; float dist=length(dm);
  vec2 push=normalize(dm+1e-5)*exp(-dist*5.)*.35*u_hover;
  float f=fbm(p*vec2(1.3,3.2)+vec2(-t*.11,.0)+push*1.5)*.5+.5;
  float fog=smoothstep(.3,.9,f)*smoothstep(.85,.1,v.y);
  col=mix(col,vec3(.9,.8,.66),fog*.7);
  for(int L=0;L<3;L++){
    float fl=float(L); vec2 g=(p+push*(.6+fl*.3))*(38.+fl*26.)+vec2(-t*(5.+fl*4.),sin(t*.7+fl)*1.5);
    vec2 id=floor(g); vec2 q=fract(g)-.5; float h=hash(id+fl*7.);
    vec2 jo=vec2(hash(id+1.3),hash(id+2.7))-.5;
    float s=smoothstep(.07+.05*h,0.,length(q-jo*.7))*step(.9,h);
    col+=s*vec3(1.,.88,.7)*(.35+.25*fl)*smoothstep(.85,.15,v.y);
  }
  col*=1.-.32*pow(length(v-.5)*1.25,2.);
  col+=grain(gl_FragCoord.xy)*.04;
  o=vec4(col,1.);
}`

// Angra: o mar da foto ondula de leve, a luz faz cáusticas e brilhos na água, e o cursor abre ondinhas.
const WATER = HEAD + `
void main(){
  float asp=u_res.x/u_res.y; vec2 p=v*vec2(asp,1.); float t=u_time;
  float sea=smoothstep(.62,.08,v.y);
  vec2 m=u_mouse*vec2(asp,1.); vec2 dm=p-m; float d=length(dm);
  float ring=sin(d*52.-t*5.)*exp(-d*6.)*u_hover;
  vec2 w=vec2(snoise(p*vec2(2.5,9.)+vec2(t*.12,t*.32)), snoise(p*vec2(2.5,9.)+vec2(-t*.1,t*.28)+7.));
  vec2 uv=cover(v,u_res,u_s0)+(w*.0032+normalize(dm+1e-5)*ring*.007)*sea;
  vec3 col=texture(u_t0,uv).rgb;
  vec2 q=p*vec2(4.,10.);
  float c=1.-abs(snoise(q+vec2(t*.18,t*.42))+snoise(q*1.8-vec2(t*.26,t*.2))*.6);
  c=pow(clamp(c,0.,1.),9.);
  col+=vec3(.72,1.,.94)*c*.22*sea;
  vec2 g=p*vec2(90.,160.); vec2 id=floor(g); float h=hash(id);
  float tw=pow(.5+.5*sin(t*(2.+h*4.)+h*40.),14.);
  float lum=dot(col,vec3(.3,.59,.11));
  col+=step(.965,h)*tw*smoothstep(.35,.8,lum)*sea*.9;
  col=mix(col,col*vec3(.93,1.03,1.06),.6);
  col*=1.-.3*pow(length(v-.5)*1.25,2.);
  col+=grain(gl_FragCoord.xy)*.035;
  o=vec4(col,1.);
}`

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, src)
  gl.compileShader(shader)
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null
}

/** Canvas por cima da foto da abertura; a `<img>` embaixo fica como fallback. */
export default function DustEffect({ src, kind = 'poeira' }: { src: string; kind?: 'poeira' | 'agua' }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const [drawn, setDrawn] = useState(false)

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setFailed(true); return }
    // Canvas novo a cada montagem: o contexto perdido na limpeza nunca é reaproveitado (StrictMode monta duas vezes).
    const cv = document.createElement('canvas')
    box.append(cv)
    const gl = cv.getContext('webgl2', { antialias: false, alpha: false })
    const vs = gl && compile(gl, gl.VERTEX_SHADER, VERT)
    const fs = gl && compile(gl, gl.FRAGMENT_SHADER, kind === 'agua' ? WATER : DUST)
    const program = gl?.createProgram()
    if (!gl || !vs || !fs || !program) { cv.remove(); setFailed(true); return }
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { cv.remove(); setFailed(true); return }
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(program, 'a')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const U = (n: string) => gl.getUniformLocation(program, n)

    let alive = true
    let raf = 0
    let visible = false
    let size = { w: 1, h: 1 }
    const st = { mx: .5, my: .5, tx: .5, ty: .5, h: 0, th: 0 }
    const t0 = performance.now()

    const frame = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio, 1.5)
      const w = cv.clientWidth * dpr | 0
      const h = cv.clientHeight * dpr | 0
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h) }
      st.mx += (st.tx - st.mx) * .08
      st.my += (st.ty - st.my) * .08
      st.h += (st.th - st.h) * .05
      gl.uniform2f(U('u_res'), w, h)
      gl.uniform2f(U('u_s0'), size.w, size.h)
      gl.uniform2f(U('u_mouse'), st.mx, st.my)
      gl.uniform1f(U('u_hover'), st.h)
      gl.uniform1f(U('u_time'), (now - t0) / 1000)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      raf = visible ? requestAnimationFrame(frame) : 0
    }
    const start = () => { if (!raf && visible) raf = requestAnimationFrame(frame) }

    const img = new Image()
    img.onload = () => {
      if (!alive) return
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.uniform1i(U('u_t0'), 0)
      size = { w: img.naturalWidth, h: img.naturalHeight }
      observer.observe(cv)
      setDrawn(true)
    }
    img.onerror = () => setFailed(true)
    img.src = src

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      start()
    })

    // Escuta na janela: sombra e créditos ficam por cima do canvas e engoliriam o ponteiro.
    const move = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect()
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
      st.th = inside ? 1 : 0
      if (inside) { st.tx = (e.clientX - r.left) / r.width; st.ty = 1 - (e.clientY - r.top) / r.height }
    }
    const lost = (e: Event) => { e.preventDefault(); setFailed(true) }
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', move, { passive: true })
    cv.addEventListener('webglcontextlost', lost)

    return () => {
      alive = false
      cancelAnimationFrame(raf)
      observer.disconnect()
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', move)
      cv.removeEventListener('webglcontextlost', lost)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      cv.remove()
    }
  }, [src, kind])

  if (failed) return null
  return <div ref={boxRef} className={`dest-dust${drawn ? ' is-on' : ''}`} aria-hidden="true" />
}
