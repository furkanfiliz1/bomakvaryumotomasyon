const {test}=require('node:test');
const assert=require('node:assert/strict');
const store=require('./helpers/store.cjs');
function space(){
 const {load}=store(), nav=load('src/utils/walkNavigation.ts');
 const room={id:'room',outline:[{x:0,z:0},{x:500,z:0},{x:500,z:500},{x:300,z:500},{x:300,z:300},{x:0,z:300}],doors:[],h:270};
 const rack={id:'r',x:190,z:145,w:150,d:50,angle:90};
 return {nav,room,rack,racks:[rack]};
}
test('walking respects concave room edges and rotated rack footprint',()=>{
 const {nav,room,rack,racks}=space(),world={room,racks};
 assert.equal(nav.walkable(world,{x:50,z:50}),true);
 assert.equal(nav.walkable(world,{x:100,z:400}),false);
 assert.equal(nav.walkable(world,{x:10,z:100}),false);
 assert.equal(nav.walkable(world,{x:190,z:145}),false);
 const p=nav.moveWalk(world,{x:50,z:145},400,0);
 assert.ok(p.x<150&&p.x>50,p);
 assert.equal(nav.walkable(world,p),true);
 const q=nav.moveWalk(world,{x:50,z:50},-300,0);
 assert.ok(q.x>=17&&q.x<50);
 assert.equal(nav.walkable(world,q),true);
});
test('walk spawn and rack jump choose safe free positions in a rotated aisle',()=>{
 const {nav,room,rack,racks}=space(),world={room,racks};
 const p=nav.walkSpawn(world);
 assert.ok(p&&nav.walkable(world,p));
 const front=nav.rackViewpoint(world,rack);
 assert.ok(front&&nav.walkable(world,front.position));
 assert.ok(front.position.x<rack.x);
 assert.ok(Math.abs(front.yaw-Math.PI/2)<.001);
 const blocker={...rack,id:'block',x:100,d:100,w:150};
 assert.equal(nav.rackViewpoint({room,racks:[rack,blocker]},rack),undefined);
});
