// Uniforms shared by reference between every material and pass.
import * as THREE from 'three';
const v = (x) => ({ value: x });
export const S = {
  uMie: v(1), tTrans: v(null), tMS: v(null), tSky: v(null), uDip: v(0), tAmb: v(null),
  uKeyDir: v(new THREE.Vector3(0, 1, 0)), uKeyLow: v(new THREE.Vector3()), uKeyHigh: v(new THREE.Vector3()),
  uOver: v(0), uFlash: v(0), uTime: v(0), uFrame: v(0),
  tN3: v(null), tN3d: v(null), tWeather: v(null),
  uCl0: v(new THREE.Vector4(1500, 3000, 0.4, 1)), uCl1: v(new THREE.Vector4(0, 0, 0.35, 0)),
  tSh0: v(null), tSh1: v(null), tSh2: v(null),
  uShM: v([new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()]),
  uShP: v([new THREE.Vector4(4, 40, .001, 0), new THREE.Vector4(1, 1, .001, 0), new THREE.Vector4(1, 1, .001, 0)]),
  tH: v(null), tNm: v(null), tSp: v(null), tTSh: v(null), tMat: v(null),
  uNight: v(0), uWet: v(0), uSnow: v(0), uBiome: v(0), uMap: v(0), uWing: v(0), uSnowL: v(0), uV0: v(new THREE.Vector4(1, 1, 1, 1)), uV1: v(new THREE.Vector4()), uV2: v(new THREE.Vector4()), uV3: v(new THREE.Vector4()), uGround: v(60), uWind: v(new THREE.Vector3()),
  uRT: v(1), uRefl: v(1), uVeg: v(1),
  uFog: v(new THREE.Vector4(0, 0, 100, 0)), uNF: v(new THREE.Vector4(.1, 400, 1, 300000)),
};
export const pick = (...k) => Object.fromEntries(k.map((n) => [n, S[n]]));

// the far scene is cut off closer than uNF.z (40 m when high up), so figures stay in the near scene well past that
export const nearD = () => Math.max(28, S.uNF.value.z * 1.5);
