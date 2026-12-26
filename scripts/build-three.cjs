// Rebuild with npm install --prefix .portable-cache/three-build three@0.160.0 esbuild@0.25.12
const fs=require('node:fs'),path=require('node:path');
const modules=path.resolve(__dirname,'../.portable-cache/three-build/node_modules');
const esbuild=require(path.join(modules,'esbuild'));
const source=fs.readFileSync(path.join(modules,'three/build/three.module.js'),'utf8');
const marker='const emptyTextures = {};';
if(!source.includes(marker))throw Error('Check Three.js WebGLState before upgrading.');
// A canvas can be reused by several race/preview renderers. WebGL2 rejects
// typed 3D uploads when a prior 2D image upload left either flag enabled.
const code=source.replace(marker,`if ( isWebGL2 ) {
  gl.pixelStorei( gl.UNPACK_FLIP_Y_WEBGL, false );
  gl.pixelStorei( gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false );
}
${marker}`);
esbuild.buildSync({
  stdin:{contents:code,sourcefile:'three.module.js'},bundle:true,supported:{'template-literal':false},format:'iife',globalName:'THREE',minify:true,
  banner:{js:'/* Three.js r160, MIT. See THREE-LICENSE.txt and scripts/build-three.cjs */'},
  footer:{js:"if(typeof module==='object' && module.exports)module.exports={...THREE};"},
  outfile:path.resolve(__dirname,'../output/vendor/three.min.js')
});
