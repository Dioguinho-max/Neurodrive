(() => {
  'use strict';
  window.createNeuroBay = (T,scene,wheels) => {
    const root=new T.Group(),wall=new T.Group(),side=new T.Group(),rollers=new T.Group();
    root.add(wall,side,rollers);scene.add(root);
    side.rotation.y=Math.PI/2;
    const cube=new T.BoxGeometry(),cylinder=new T.CylinderGeometry(.5,.5,1,20);
    const enamel=new T.MeshStandardMaterial({roughness:.52,metalness:.24});
    const light=new T.MeshBasicMaterial();
    const steel=0x526677,black=0x101c25,mint=0x42e5b0,silver=0xb9cdda,red=0xd84938;
    // Agrupa detalhes estáticos por geometria e material.
    const stamp=new T.Object3D(),batches=[];
    function piece(parent,color,x,y,z,w,h,d,rz=0,geometry=cube,rx=0,mat=enamel){
      let batch=batches.find(b=>b.parent===parent&&b.geometry===geometry&&b.mat===mat);
      if(!batch){batch={parent,geometry,mat,items:[]};batches.push(batch);}
      stamp.position.set(x,y,z);stamp.scale.set(w,h,d);stamp.rotation.set(rx,0,rz);stamp.updateMatrix();
      batch.items.push([stamp.matrix.clone(),new T.Color(color)]);
    }
    for(const panel of [wall,side]){
      piece(panel,0x1b3140,0,9,-15,54,19,.4);
      for(let x=-24;x<=24;x+=4)piece(panel,black,x,9,-14.7,.09,19,.1);
      piece(panel,mint,0,10.8,-14.6,52,.16,.15);
      for(const x of [-10,0,10])piece(panel,0xc8f6ff,x,12,-14.5,8,.38,.4,0,cube,0,light);
      // Estante com filtros, caixas de peças e frascos.
      for(const x of [-11,-4])piece(panel,steel,x,4.6,-12.3,.24,10,2.5);
      for(let i=0;i<4;i++){
        const y=i*2.35;
        piece(panel,steel,-7.5,y,-12.3,7,.22,2.6);
        for(let j=0;j<4;j++){
          const x=-9.9+j*1.6;
          if(i%2){
            piece(panel,j%2?red:mint,x,y+.82,-12.3,1,1.4,1,0,cylinder);
            piece(panel,silver,x,y+1.6,-12.3,.65,.22,.65,0,cylinder);
          }else{
            piece(panel,j%2?0x996338:black,x,y+.77,-12.3,1.4,1.3,2);
            piece(panel,silver,x,y+.8,-11.27,.84,.34,.07);
          }
        }
      }
      // Bancada, gavetas e chaves de boca em ordem de tamanho.
      piece(panel,black,4,6.6,-14.4,13,6,.35);
      piece(panel,steel,4,3.5,-12.9,13.5,.38,3.9);
      for(const x of [0,8]){
        piece(panel,red,x,1.4,-12.9,4,3.8,3.3);
        for(let j=0;j<4;j++)piece(panel,black,x,.18+j*.85,-11.2,3.6,.19,.15);
      }
      for(let i=0;i<9;i++){
        const x=-1.1+i*1.24,h=3.1-i*.19;
        piece(panel,silver,x,8-h/2,-14,.21,h,.2);
        for(const sign of [-1,1]){
          const y=sign>0?8:8-h;
          piece(panel,silver,x,y,-14,.64,.22,.22);
          for(const dir of [-1,1])piece(panel,silver,x+dir*.28,y+sign*.2,-14,.17,.48,.23,-dir*sign*.22);
        }
      }
      for(let i=0;i<4;i++){
        piece(panel,black,12.4,.2+i*1.4,-12,3.4,1.28,3.4,0,cylinder);
        piece(panel,steel,12.4,.2+i*1.4,-12,3.45,.08,3.45,0,cylinder);
      }
    }
    for(let i=-24;i<=24;i+=4){
      piece(root,steel,i,-.49,0,.04,.035,48);
      piece(root,steel,0,-.49,i,48,.035,.04);
    }
    piece(root,0x223343,0,-.29,0,21,.37,12);
    for(const sign of [-1,1]){
      piece(root,mint,0,-.08,sign*5.85,21,.06,.11);
      for(let i=-9;i<=9;i++)piece(root,0xffb53c,i,-.08,sign*5.45,.46,.05,.42);
    }
    const drums=[];
    const drumMat=new T.MeshStandardMaterial({color:0x7898ac,metalness:.62});
    const stripeMat=new T.MeshBasicMaterial({color:mint});
    for(const {pivot,x,z} of wheels){
      piece(rollers,black,x,-.08,z,4.2,.09,2.6);
      for(const dir of [-1,1]){
        const drum=new T.Mesh(cylinder,drumMat);
        drum.rotation.x=Math.PI/2;drum.position.set(x+dir*.97,-.56,z);
        drum.scale.set(1.54,2.36,1.54);
        const stripe=new T.Mesh(cube,stripeMat);
        stripe.scale.set(.05,.97,.02);stripe.position.z=.5;drum.add(stripe);
        rollers.add(drum);drums.push(drum);
      }
    }
    const meshes=batches.map(({parent,geometry,mat,items})=>{
      const mesh=new T.InstancedMesh(geometry,mat,items.length);
      items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
      parent.add(mesh);return mesh;
    });
    return {
      show(active,dyno){root.visible=active;rollers.visible=dyno;},
      frame(camera){wall.visible=camera.z>-10;side.visible=camera.x>-10;},
      spin(distance){
        for(const {pivot} of wheels)pivot.children[0].rotation.z=-distance/1.65;
        for(const drum of drums)drum.rotation.y=distance/.77;
      },
      dispose(){scene.remove(root);for(const m of meshes)m.dispose();for(const r of [cube,cylinder,enamel,light,drumMat,stripeMat])r.dispose();}
    };
  };
})();
