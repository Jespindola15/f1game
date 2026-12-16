// Longitudinal metres on APEX's own line, not official race chainage.
// Lateral positions are positive on the right. Each service bay is outside the barrier.
export const places={
 monza:{trees:['plane-tree','lombardy-poplar','italian-cypress-mature'],bridge:[405,3150,4380],posts:[650,1760,2130,2480,3470,4760],screens:[315,2250,3680,4930],stands:[770,1880,3550,4890],groves:[245,1060,1480,2650,2850,3370,3960,4500,5170]},
 spielberg:{trees:['norway-spruce','scots-pine','young-spruce'],bridge:[925,3370],posts:[290,1200,2040,2620,3050,3850],screens:[205,1140,2260,3650],stands:[415,1310,1930,3550],groves:[530,750,1010,1610,2360,2770,3190,3750,4020]},
 silverstone:{trees:['silver-birch','sugar-maple','plane-tree'],bridge:[606,1800,4500],posts:[260,970,2180,2650,3510,4150,5130],screens:[192,1260,2460,3750,5240],stands:[420,1100,2120,3300,5090],groves:[510,1380,1900,2520,3910,4720,5630]},
 suzuka:{trees:['ginkgo-tree','pruned-garden-pine','cherry-blossom-tree'],bridge:[],posts:[565,1240,2230,2750,3690,4850,5420],screens:[475,1570,2840,5210],stands:[],groves:[850,1300,1700,2050,2970,3500,3920,4620,5050]}
}
export function plan(v,road){
 const out=[],site=places[v.id],jp=!v.file
 const add=(id,s,d,y=0,angle=-Math.sign(d)*Math.PI/2,range=180,action='',height=0)=>{
  out.push({id,s:(s+road.raw)%road.raw,d,y,angle,range,action,height})
 }
 const edge=(s,side,extra=3)=>side*(road.sample(s,side).wall+extra)
 const person=(id,s,d,action,angle=-Math.sign(d)*Math.PI/2,y=0)=>add(id,s,d,y,angle,125,action)
 const box=jp?12:17.5
 // Mechanics on the original Suzuka pit apron or on the pit side of the straight.
 for(const [s,motion] of [[9,'look_around'],[15,'work'],[25,'talk'],[27,'idle'],[42,'walk'],[75,'wave'],[-18,'work']])
  person('pit-crew',s,box,motion,motion==='walk'?Math.PI:motion==='talk'?Math.PI:-1.23)
 for(const [i,id] of ['pit-jack','wheel-gun','race-tyre-stack','tyre-trolley','tool_cart','metal_tool_chest','hand_truck','industrial_storage_cart','portable_welding_cart','korean_fire_extinguisher_01','ladder_sectioned_01','worn_metal_rack','metal_toolbox','metal_jerrycan','portable_generator','cardboard_box_01','industrial_pastic_container','plastic_crate_01','plastic_crate_02','wooden_crate_01','wooden_crate_02','plastic_container'].entries())
  add(id,13+i*3,box+1.8,0,0,70)
 for(const s of [8,33,59]){
  add('pit-gantry',s,box+4,0,-Math.PI/2)
  add('pit-wall',s-3,box+2.9,0,-Math.PI/2)
 }
 const desk=box+1.9
 add('metal_office_desk',-5,desk,0,-Math.PI/2,75,'',.78)
 for(const [id,s,y] of [['desktop-monitor',-4.6,.79],['mechanical-keyboard',-4.6,.795],['classic_laptop',-5.4,.8],['clipboard',-5,.79],['metal_stool_01',-5,0]])
  add(id,s,desk+(id==='mechanical-keyboard'?-.22:id==='metal_stool_01'?-1:0),y,-Math.PI/2,45)
 person('casual-walker',-6,desk-1,'talk',0)
 add('bench_vice_01',-20,desk);add('adjustable_wrench',-19.3,desk)
 if(!jp){
  for(let i=-8;i<=8;i++)add('pit-garage',i*12,31,0,-Math.PI/2,350)
  for(let i=0;i<5;i++)add('team-truck',-74+27*i,46,0,0,240)
  add('winners-podium-stage',99,20,0,-Math.PI/2,215)
  for(const s of [-65,64,135,213])add('floodlight-mast',s,20,0,-Math.PI/2,480)
  add('security_camera_01',39,23,6);add('security_camera_02',87,23,6)
  for(const s of site.bridge)add('track-footbridge',s,0,0,0,380)
  for(const s of site.stands){
   const side=road.sample(s+36).k>0?-1:1
   for(let j=-1;j<=1;j++)add('grandstand',s+j*20,side*25,0,-side*Math.PI/2,320)
  }
 }
 // Rescue fleet at pit out. Recovery equipment at chicanes and hairpins.
 const pitOut=jp?235:147
 const pad=(id,s,x=0,rot=0)=>add(id,s,edge(s,1,3+x),0,rot,190)
 for(const [i,id] of ['electric-gt','estate-car','ambulance','suv','fire-engine','delivery-van'].entries())pad(id,pitOut+i*10)
 for(const [i,id] of ['medical_box','wheelchair_01','fire_hydrant','traffic-cone','steel-crowd-control-barrier','portable_searchlight'].entries())pad(id,pitOut+16+i*2,-1.6)
 person('road-worker',pitOut+15,edge(pitOut+15,1,1),'idle')
 for(const [i,s] of site.posts.entries()){
  const side=road.sample(s+35).k>0?-1:1
  const D=(t,x)=>edge(t,side,x)
  add('marshal-post',s,D(s,3))
  person('race-marshal',s-3,D(s-3,1),'look_around')
  person('race-marshal',s+3,D(s+3,1),i%2?'wave':'talk')
  add(i%2?'tow-truck':'mobile-crane',s+14,D(s+14,5),0,0,245)
  add('tv-camera-tower',s-17,D(s-17,3),0,-side*1.25,280)
  add('camera-tripod',s-8,D(s-8,1.3))
  add('digital-camera',s-8,D(s-8,1.3),1.3)
  person('casual-walker',s-8,D(s-8,1.95),'observe')
  if(!jp)for(let j=-3;j<=3;j++){
   const t=s+3.94*j
   const stretch=Math.max(.7,1-road.sample(t).k*side*15.32)
   add(i%2?'foam-barrier':'tyre-barrier',t,side*15.32,0,-side*Math.PI/2,130)
   out.at(-1).stretch=stretch
  }
 }
 for(const [i,s] of site.screens.entries()){
  const side=i%2?1:-1
  add('big-screen',s,edge(s,side,6),0,-side*.79,385)
  add('flood_lights',s+12,edge(s+12,side,3))
  for(let j=0;j<4;j++)person('casual-walker',s+4+j*1.1,edge(s+4+j*1.1,side,1.25),['clap','wave','talk','observe'][j])
 }
 // Maintenance compound, visitor area, catering and camping.
 const compound={monza:3040,silverstone:1580,spielberg:1640,suzuka:3390}[v.id]
 for(const [i,id] of ['site-cabins','pickup-truck','forklift','fuel-truck','golf-cart','utility_box_01','utility_box_02','power_box_01','concrete_road_barrier','concrete_road_barrier_02','temporary-mesh-fence-panel','catch-fence','street_lamp_01','street_lamp_02'].entries())
  pad(id,compound+i*10,2)
 person('road-worker',compound+21,edge(compound+21,1,1.5),'walk',0)
 const camp=site.screens[2]+90
 for(const [i,id] of ['motorhome','camping-tent','orange-tarp-street-tent','beach-umbrella','wooden_picnic_table','outdoor_table_chair_set_01','plastic_monobloc_chair_01','metal_trash_can'].entries())
  add(id,camp+i*6,edge(camp+i*6,-1,6))
 if(v.id==='silverstone'){
  add('aircraft-hangar',1640,68,0,-Math.PI/2,610)
  add('control-tower',1850,47,0,-Math.PI/2,650)
  for(let i=0;i<12;i++)add('pit-garage',3020+i*12,35,0,-Math.PI/2,390)
 }
 if(v.id==='monza')add('warehouse',2880,55,0,-Math.PI/2,365)
 const patches=['grass_medium_01','grass_medium_02','grass_bermuda_01','shrub_01','shrub_02','shrub_03','shrub_04','nettle_plant','weed_plant_02','periwinkle_plant','flower_gazania','flower_ursinia','flower_heliophila','flower_stinkkruid','pine_sapling_small','rock_07','rock_09','rock_moss_set_01','sand_rocks_small_01']
 for(const [i,s] of site.groves.entries()){
  const side=i%2?1:-1
  for(let j=0;j<7;j++){
   const t=s+12*j
   if(site.stands.some(a=>Math.abs(a-t)<46)||site.screens.some(a=>Math.abs(a-t)<22)||site.posts.some(a=>Math.abs(a-t)<32))continue
   add(site.trees[(i+j%2)%3],t,edge(t,side,9+j%2*4),-.45,j*2.4,225)
  }
  for(let k=0;k<3;k++){
   const id=patches[(i*3+k)%patches.length]
   for(let j=0;j<6;j++){
    const t=s+3*j+k*19
    add(id,t,jp?edge(t,side,1.2):side*(12.5+.5*(j%3)),0,j*1.1,60,'',id.startsWith('flower')?.42:1)
   }
  }
 }
 return out
}
