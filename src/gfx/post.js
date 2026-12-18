import * as T from 'three'
// Composición en HDR: oclusión ambiental, resplandor, desenfoque de movimiento, revelado
// y antialiasing. El alfa de la imagen marca el auto (0): no se desenfoca ni se oscurece.
const quad = 'varying vec2 st;void main(){st=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}'
const pass = (uniforms, fragmentShader, defines = {}) => new T.ShaderMaterial({ uniforms, vertexShader: quad, fragmentShader: 'varying vec2 st;\n' + fragmentShader, defines, depthTest: false, depthWrite: false, toneMapped: false })
const V = (value) => ({ value })
export function createPost(renderer) {
  const scene = new T.Scene(), cam = new T.Camera(), tri = new T.BufferGeometry()
  tri.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const mesh = new T.Mesh(tri); mesh.frustumCulled = false; scene.add(mesh)
  let color = null, samples = -1, w = 0, h = 0, aoOn = -1
  const half = { type: T.HalfFloatType, depthBuffer: false }, chain = Array.from({ length: 5 }, () => new T.WebGLRenderTarget(1, 1, half))
  const shade = new T.WebGLRenderTarget(1, 1, { depthBuffer: false }), soft = new T.WebGLRenderTarget(1, 1, { depthBuffer: false }), flat = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const lens = V(new T.Vector4()), texel = V(new T.Vector2()), depth = V(null), source = V(null)
  const LINEAR = 'uniform vec4 lens;float far_(float z){return lens.x*lens.y/(lens.y-z*(lens.y-lens.x));}'
  // Oclusión en pantalla, a media resolución: busca por dirección el ángulo del horizonte.
  const ao = pass({ depth, lens, texel, power: V(1) }, `uniform sampler2D depth;uniform vec2 texel;uniform float power;${LINEAR}
    vec3 at(vec2 q){float z=far_(texture2D(depth,q).r);return vec3((q*2.-1.)*lens.zw*z,z);}
    void main(){
      float raw=texture2D(depth,st).r;vec3 p=at(st);if(raw>=.99999||p.z>70.){gl_FragColor=vec4(1.);return;}
      vec3 a=at(st+vec2(texel.x,0.))-p,b=p-at(st-vec2(texel.x,0.)),c=at(st+vec2(0.,texel.y))-p,d=p-at(st-vec2(0.,texel.y));
      vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));if(n.z>0.)n=-n;
      float noise=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      float radius=1.5,reach=min(.16,radius/(p.z*lens.w)*.5),sum=0.;
      for(int i=0;i<DIRS;i++){float ang=(float(i)+noise)*6.2831853/float(DIRS);vec2 ray=vec2(cos(ang)*lens.w/lens.z,sin(ang))*reach;float top=.12;
        for(int j=1;j<=STEPS;j++){float k=(float(j)-.5*noise)/float(STEPS);vec3 q=at(st+ray*k*k)-p;float l=length(q);top=max(top,dot(q/l,n)*(1.-smoothstep(radius*.4,radius,l)));}
        sum+=top-.12;}
      gl_FragColor=vec4(vec3(clamp(1.-power*sum/float(DIRS),0.,1.)),1.);}`, { DIRS: 4, STEPS: 3 })
  const smooth_ = pass({ depth, lens, source: V(shade.texture), texel }, `uniform sampler2D depth,source;uniform vec2 texel;${LINEAR}
    void main(){float z=far_(texture2D(depth,st).r),s=0.,t=0.;for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){vec2 q=st+vec2(x,y)*texel;float k=1./(.02+abs(far_(texture2D(depth,q).r)-z)/z);s+=texture2D(source,q).r*k;t+=k;}gl_FragColor=vec4(vec3(s/t),1.);}`)
  const down = pass({ source, texel: V(new T.Vector2()), first: V(0), knee: V(1) }, `uniform sampler2D source;uniform vec2 texel;uniform float first,knee;
    vec3 g(vec2 o){vec4 c=texture2D(source,st+o*texel);vec3 k=min(c.rgb,vec3(40.));if(first>.5){float l=max(k.r,max(k.g,k.b));k*=max(0.,l-knee)/max(l,.001);k/=1.+.05*l;k*=mix(.45,1.,c.a);}return k;}
    void main(){gl_FragColor=vec4((g(vec2(0.))*4.+g(vec2(1.,1.))+g(vec2(-1.,1.))+g(vec2(1.,-1.))+g(vec2(-1.,-1.)))*.125,1.);}`)
  const up = new T.ShaderMaterial({ ...{ uniforms: { source, texel: V(new T.Vector2()) }, vertexShader: quad, fragmentShader: `varying vec2 st;uniform sampler2D source;uniform vec2 texel;
    void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture2D(source,st+vec2(x,y)*texel).rgb*float((2-abs(x))*(2-abs(y)));gl_FragColor=vec4(c/16.,1.);}`, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: T.AdditiveBlending } })
  const develop = pass({ source: V(null), depth, shade: V(null), glare: V(null), hasAO: V(0), glow: V(0), white: V(new T.Vector3(1, 1, 1)), exposure: V(1), toneMappingExposure: V(1), motion: V(0), before: V(new T.Matrix4()), size: V(new T.Vector2()), last: V(1), lens_: V(0), clock: V(0), flow: V(0), wind: V(0) }, `
    #include <common>
    #include <tonemapping_pars_fragment>
    uniform sampler2D source,depth,shade,glare;uniform vec3 white;uniform float hasAO,glow,exposure,motion,last;uniform mat4 before;uniform vec2 size;uniform float lens_,clock,flow,wind;
    // Gotas en el vidrio de la cámara o en el visor: cada una muestra la escena dada vuelta.
    vec3 hash3(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
    vec4 wetGlass(vec2 p){
      vec2 sum=vec2(0.);float mask=0.,rim=0.,ring=length(p),clear_=length(p*vec2(1.,.5));
      // El centro queda más limpio para poder manejar.
      float cover=lens_*mix(.12,1.,smoothstep(.16,.62,clear_));
      for(int n=0;n<2;n++){float cell=n==0?.062:.118;vec2 q=p/cell+float(n)*5.3,i=floor(q);vec3 h=hash3(i+float(n)*71.);float turn=h.z*7.+clock*(.10+.16*h.x)*(1.+1.6*wind),life=fract(turn);h=fract(h+floor(turn)*vec3(.618,.755,.569));
        float r=(.10+.24*h.y*h.y)*smoothstep(0.,.03,life)*(1.-smoothstep(.55,1.,life))*step(h.z,cover*(n==0?.42:.26));if(r<.03)continue;
        vec2 d=(fract(q)-.5-(h.xy-.5)*(1.-2.*r))/r;d*=1.+.12*sin(atan(d.y,d.x)*3.+h.x*20.);float l=dot(d,d),m=smoothstep(1.,.55,l);if(m>mask){mask=m;sum=d*cell*r;rim=m*smoothstep(.3,.95,l);}}
      // Con velocidad el aire las estira hacia afuera.
      if(wind>.15&&ring>.1){float ang=atan(p.y,p.x)*11.,lane=floor(ang);vec3 a=hash3(vec2(lane,3.));float s=log(ring)*2.6-flow*(.35+.6*a.y)+a.z*9.,f=fract(s);vec3 h=hash3(vec2(lane,floor(s)+40.));
        float x=(fract(ang)-.5-(h.y-.5)*.5)*2.,w=.12+.16*f,m=step(h.x,cover*.34*wind)*smoothstep(1.,.4,abs(x)/w)*smoothstep(0.,.3,f)*smoothstep(1.,.9,f);if(m>mask){mask=m;vec2 o=vec2(-p.y,p.x)/ring;sum=o*x*.02;rim=m*.3;}}
      return vec4(sum,mask,rim);}
    float noise(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
    void main(){
      vec4 glass=vec4(0.);if(lens_>.01)glass=wetGlass((st-vec2(.5,.56))*vec2(size.x/size.y,1.));
      vec2 sv=clamp(st-glass.xy*vec2(size.y/size.x,1.)*glass.z*2.6,.002,.998);vec4 c=texture2D(source,sv);vec3 col=c.rgb;
      if(glass.z>.01){vec2 e=1.6/size;col=(col*2.+texture2D(source,sv+e).rgb+texture2D(source,sv-e).rgb)*.25;col*=1.+glass.z*.10-glass.w*.30;}
      if(motion>0.&&c.a>.5&&glass.z<.01){
        vec4 ndc=vec4(st,min(texture2D(depth,st).r,.99999),1.)*2.-1.;ndc.w=1.;vec4 q=before*ndc;
        vec2 path=(ndc.xy-q.xy/max(q.w,.001))*.5*motion;float len=length(path*size);path*=min(1.,28./max(len,.001));
        if(len>1.){float t=1.;float j=noise(gl_FragCoord.xy)-.5;for(int i=1;i<=7;i++){vec2 u=st-path*((float(i)+j)/7.-.5);vec4 k=texture2D(source,u);if(k.a>.5){col+=k.rgb;t++;}}col/=t;}
      }
      if(hasAO>.5){float a=texture2D(shade,st).r,l=dot(col,vec3(.2126,.7152,.0722));a=mix(1.,a,mix(.35,1.,c.a)*(1.-.45*smoothstep(.6,2.4,l)));col*=mix(vec3(a),vec3(pow(a,.8),pow(a,.92),a),.5);}
      col+=texture2D(glare,st).rgb*glow;
      col=ACESFilmicToneMapping(col*white*exposure);
      // Revelado: sombras apenas frías, luces apenas cálidas y contraste suave.
      float y=dot(col,vec3(.2126,.7152,.0722));col=mix(vec3(y),col,1.07);
      col+=vec3(-.0004,0.,.0007)*(1.-y)*(1.-y)+vec3(.010,.004,-.006)*y*y;
      vec2 e=(st-.5)*vec2(1.15,1.);col*=1.-.10*smoothstep(.35,1.05,dot(e,e)*2.);
      col=clamp(col,0.,1.);
      vec4 encoded=vec4(mix(pow(col,vec3(.41666))*1.055-.055,col*12.92,vec3(lessThanEqual(col,vec3(.0031308)))),1.);
      encoded.rgb+=(noise(gl_FragCoord.xy+7.)-.5)/255.;gl_FragColor=encoded;}`)
  const edge = pass({ source: V(flat.texture), texel: V(new T.Vector2()), smooth_: V(1), crisp: V(0.2) }, `uniform sampler2D source;uniform vec2 texel;uniform float smooth_,crisp;
    float L(vec3 c){return dot(c,vec3(.299,.587,.114));}vec3 S(vec2 o){return texture2D(source,st+o*texel).rgb;}
    void main(){vec3 m=S(vec2(0.)),n=S(vec2(0.,1.)),s=S(vec2(0.,-1.)),e=S(vec2(1.,0.)),w=S(vec2(-1.,0.));
      float M=L(m),N=L(n),Z=L(s),E=L(e),W=L(w),lo=min(M,min(min(N,Z),min(E,W))),hi=max(M,max(max(N,Z),max(E,W))),range=hi-lo;vec3 c=m;
      if(smooth_>.5&&range>max(.035,hi*.1)){
        float nw=L(S(vec2(-1.,1.))),ne=L(S(vec2(1.,1.))),sw=L(S(vec2(-1.,-1.))),se=L(S(vec2(1.,-1.)));
        vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se));float r=max((nw+ne+sw+se)*.03125,.0078);d=clamp(d/(min(abs(d.x),abs(d.y))+r),-8.,8.);
        vec3 a=.5*(S(d*(1./3.-.5))+S(d*(2./3.-.5))),b=a*.5+.25*(S(d*-.5)+S(d*.5));float y=L(b);c=(y<lo||y>hi)?a:b;
      }else{ // Nitidez sólo donde no hay bordes duros, limitada al rango local.
        vec3 k=m+(m-(n+s+e+w)*.25)*crisp;c=clamp(k,min(m,min(min(n,s),min(e,w)))-.02,max(m,max(max(n,s),max(e,w)))+.02);}
      gl_FragColor=vec4(c,1.);}`)
  const draw = (material, target) => { mesh.material = material; renderer.setRenderTarget(target); renderer.render(scene, cam) }
  function resize(nw, nh, aa) {
    const n = { msaa2: 2, msaa4: 4 }[aa] || 0
    if (nw === w && nh === h && n === samples) return
    w = nw; h = nh
    if (n !== samples) { color?.depthTexture?.dispose(); color?.dispose(); color = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: n, minFilter: T.LinearFilter }); color.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType); samples = n } else color.setSize(w, h)
    let x = w, y = h; for (const t of chain) { x = Math.max(1, x >> 1); y = Math.max(1, y >> 1); t.setSize(x, y) }
    shade.setSize(w >> 1, h >> 1); soft.setSize(w >> 1, h >> 1); flat.setSize(w, h)
    depth.value = color.depthTexture; texel.value.set(2 / w, 2 / h); develop.uniforms.size.value.set(w, h); edge.uniforms.texel.value.set(1 / w, 1 / h)
  }
  const now = new T.Matrix4(), then = new T.Matrix4(), inverse = new T.Matrix4(); let known = false
  return {
    get target() { return color }, resize,
    materials: [ao, smooth_, down, up, develop, edge],
    cut() { known = false },
    run(view, o, dt, timed) {
      lens.value.set(view.near, view.far, Math.tan((view.fov * Math.PI) / 360) * view.aspect, Math.tan((view.fov * Math.PI) / 360))
      if (o.ao) timed('oclusión', () => { if (aoOn !== o.ao) { aoOn = o.ao; ao.defines.DIRS = [0, 3, 4, 6][o.ao]; ao.defines.STEPS = [0, 3, 4, 6][o.ao]; ao.needsUpdate = true } ao.uniforms.power.value = 1.5; draw(ao, shade); draw(smooth_, soft) })
      timed('composición', () => {
        const D = develop.uniforms
        if (o.bloom) {
          let prev = color.texture; chain.forEach((t, i) => { source.value = prev; down.uniforms.first.value = i ? 0 : 1; down.uniforms.knee.value = 1.15 / D.exposure.value; down.uniforms.texel.value.set(1 / t.width, 1 / t.height).multiplyScalar(0.62); draw(down, t); prev = t.texture })
          for (let i = chain.length - 1; i > 0; i--) { source.value = chain[i].texture; up.uniforms.texel.value.set(1 / chain[i].width, 1 / chain[i].height); const clear = renderer.autoClear; renderer.autoClear = false; draw(up, chain[i - 1]); renderer.autoClear = clear }
        }
        now.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse); inverse.copy(now).invert()
        D.before.value.multiplyMatrices(then, inverse); D.motion.value = known && o.blur && dt > 0.001 ? Math.min(1, (o.blur * 0.0167) / dt) : 0; then.copy(now); known = true
        D.source.value = color.texture; D.shade.value = soft.texture; D.hasAO.value = o.ao ? 1 : 0; D.glare.value = chain[0].texture; D.glow.value = o.bloom ? 0.11 : 0
        edge.uniforms.smooth_.value = o.aa === 'fxaa' ? 1 : 0; edge.uniforms.crisp.value = o.scale < 1 ? 0.4 : 0.22
        draw(develop, flat); draw(edge, null)
      })
    },
    // Agua en el lente: 0 seco, 1 empapado.
    glass(amount, t, flow, wind) { const D = develop.uniforms; D.lens_.value = amount; D.clock.value = t; D.flow.value = flow; D.wind.value = wind },
    look: () => ({ exposure: develop.uniforms.exposure.value, white: develop.uniforms.white.value }),
    setExposure(v, white = [1, 1, 1]) { develop.uniforms.exposure.value = v; develop.uniforms.white.value.set(...white) },
  }
}
