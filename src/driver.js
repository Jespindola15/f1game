import * as T from 'three'
import { wetBody } from './gfx/water.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
// Brazos del piloto: los guantes van tomados del volante y giran con él; cada manga une la muñeca
// con un codo fijo en el habitáculo. Los colores son los de la escudería.
const CUFF = { izq: [-0.1549, 0.0111, 0.0956], der: [0.1549, 0.0111, 0.0955] }
const ELBOW = { izq: [-0.235, 0.43, -0.36], der: [0.235, 0.43, -0.36] }
const UP = new T.Vector3(0, 1, 0)
// glove: cuero oscuro con las zonas claras del modelo en el color del equipo. Si no, tela del buzo con una franja.
function cloth(maps, kit, glove) {
  const m = new T.MeshStandardMaterial({ map: maps.color, normalMap: maps.normal, roughnessMap: maps.orm, aoMap: maps.orm, roughness: 1, metalness: 0, side: T.DoubleSide, normalScale: new T.Vector2(1.15, 1.15) })
  m.name = glove ? 'guante' : 'buzo'
  m.onBeforeCompile = (s) => {
    s.uniforms.tintA = kit.tintA; s.uniforms.tintB = kit.tintB
    s.vertexShader = 'varying vec3 vIn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvIn=position;')
    s.fragmentShader = 'uniform vec3 tintA,tintB;varying vec3 vIn;\n' + s.fragmentShader.replace('#include <map_fragment>', glove ? `
      vec3 q=texture2D(map,vMapUv).rgb;float l=dot(q,vec3(.3,.6,.1)),soft=smoothstep(.006,.03,q.g-q.r);
      vec3 team=mix(tintB,tintA,step(dot(tintB,vec3(.33)),.04));
      diffuseColor.rgb=mix(vec3(.026)+l*.3,team*(.5+l*3.2),soft*.9);` : `
      vec3 q=texture2D(map,vMapUv).rgb;float l=dot(q,vec3(.3,.6,.1)),w=length(vIn.xy);
      float band=smoothstep(.195,.2,vIn.z)*(1.-smoothstep(.235,.24,vIn.z))+smoothstep(.248,.252,vIn.z)*(1.-smoothstep(.262,.266,vIn.z));
      float cuff=1.-smoothstep(.083,.086,vIn.z);
      diffuseColor.rgb=mix(mix(tintA,tintB,clamp(band,0.,1.)),vec3(.02),cuff)*(.88+l*.5);`)
      .replace(/}\s*$/, 'gl_FragColor.a=0.;}')
    wetBody(s, { at: 'vIn', cloth: true })
  }
  m.customProgramCacheKey = () => 'piloto' + glove
  return m
}
export async function createArms({ chassis, wheel, kit, base = '/driver/' }) {
  const images = new T.TextureLoader(), map = async (n, srgb) => { const t = await images.loadAsync(base + n + '.webp'); t.flipY = false; t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; return t }
  const [gltf, color, normal, orm] = await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base + 'hands.glb'), map('color', true), map('normal'), map('orm')])
  const maps = { color, normal, orm }, skin = [cloth(maps, kit, false), cloth(maps, kit, true)], sleeves = [], parts = []
  gltf.scene.updateMatrixWorld(true); const meshes = []; gltf.scene.traverse((o) => o.isMesh && meshes.push(o))
  for (const o of meshes) {
    // Las posiciones cuantizadas se pasan a metros.
    const name = /guante|manga/.test(o.name) ? o.name : o.parent.name, p = o.geometry.attributes.position, at = new Float32Array(p.count * 3), v = new T.Vector3()
    for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray(at, i * 3)
    const g = o.geometry.clone(); g.setAttribute('position', new T.BufferAttribute(at, 3)); g.computeBoundingSphere()
    const glove = name.startsWith('guante'), side = name.slice(-3), m = new T.Mesh(g, skin[glove ? 1 : 0]); m.name = name; m.castShadow = m.receiveShadow = true; parts.push(m)
    if (glove) wheel.add(m); else { chassis.add(m); sleeves.push({ m, cuff: new T.Vector3(...CUFF[side]), elbow: new T.Vector3(...ELBOW[side]), side: side === 'der' ? 1 : -1 }) }
  }
  const at = new T.Vector3(), x = new T.Vector3(), y = new T.Vector3(), z = new T.Vector3(), M = new T.Matrix4()
  return {
    parts,
    // elbow: posición de los codos cuando la carrocería tiene otro habitáculo.
    show(on, elbow = ELBOW.der) { for (const m of parts) m.visible = on; for (const s of sleeves) s.elbow.set(s.side * elbow[0], elbow[1], elbow[2]) },
    update() {
      wheel.updateMatrix()
      for (const s of sleeves) {
        at.copy(s.cuff).applyMatrix4(wheel.matrix); z.copy(s.elbow).sub(at).normalize(); x.crossVectors(UP, z).normalize(); y.crossVectors(z, x)
        s.m.position.copy(at); s.m.quaternion.setFromRotationMatrix(M.makeBasis(x, y, z)); s.m.rotateZ(wheel.rotation.z * 0.45)
      }
    },
  }
}
