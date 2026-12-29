/* Demo data layer: everything lives in this browser's localStorage. All patients are fictional. */
const S=(()=>{
const KEY='myozenith-demo-3',p2=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`,D=s=>{const[a,b,c]=s.split('-');return new Date(a,b-1,c)};
const add=(s,n)=>{const d=D(s);d.setDate(d.getDate()+n);return iso(d)},monday=s=>add(s,-((D(s).getDay()+6)%7));
const t12=m=>`${Math.floor(m/60)%12||12}:${p2(m%60)} ${m<720?'AM':'PM'}`,nice=s=>D(s).toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric'}),short=s=>D(s).toLocaleDateString('en-IN',{day:'numeric',month:'short'});
const rs=n=>'₹'+Math.round(n).toLocaleString('en-IN'),age=d=>{if(!d)return'';const a=D(d),b=new Date();return b.getFullYear()-a.getFullYear()-(b<new Date(b.getFullYear(),a.getMonth(),a.getDate())?1:0)};
const id=db=>++db.seq,code=n=>'MZ/'+String(n).padStart(7,'0');
const sum=(a,f)=>a.reduce((t,x)=>t+f(x),0);
/* one running balance per patient: payments minus invoices */
const bal=(db,pid,upto)=>sum(db.receipts.filter(r=>r.pid==pid&&(!upto||r.date<=upto)),r=>r.amount)-sum(db.invoices.filter(r=>r.pid==pid&&(!upto||r.date<=upto)),r=>r.amount);
const due=(db,p)=>Math.max(0,-bal(db,p)),credit=(db,p)=>Math.max(0,bal(db,p));
/* invoice.amount is what the patient pays; invoice.disc is what was taken off, so price = amount + disc */
const price=i=>i.amount+(i.disc||0);
/* payments settle the oldest invoice first */
const paidOf=(db,inv)=>{let m=sum(db.receipts.filter(r=>r.pid==inv.pid),r=>r.amount);for(const i of db.invoices.filter(i=>i.pid==inv.pid).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.id-b.id)){const x=Math.min(m,i.amount);if(i.id==inv.id)return x;m-=x}return 0};
const clash=(db,a)=>db.appts.find(b=>b.id!=a.id&&(b.doc==a.doc||db.settings.solo||a.pid&&b.pid==a.pid)&&b.date==a.date&&!b.allDay&&!['Cancelled','Missed'].includes(b.status)&&b.start<a.start+a.dur&&a.start<b.start+b.dur);
const invoice=(db,pid,doc,date,desc,amount,appt,o={})=>{const i={id:id(db),no:'INV-'+String(++db.invNo).padStart(4,'0'),pid,doc,date,desc,amount,appt,by:'Front desk',cat:'Clinic',...o};db.invoices.push(i);return i};
const receipt=(db,pid,date,amount,mode,note='')=>{const r={id:id(db),no:'RCT-'+String(++db.rctNo).padStart(4,'0'),pid,date,amount,mode,note};db.receipts.push(r);return r};
/* a package is used up by visits, not by product sales */
const used=(db,pl)=>Math.min(pl.sessions,db.invoices.filter(i=>i.pid==pl.pid&&!i.sale&&i.date>=pl.date).length),left=(db,pl)=>pl.sessions-used(db,pl);
const activePlan=(db,pid)=>db.plans.filter(p=>p.pid==pid&&left(db,p)>0).at(-1);
const lastVisit=(db,pid)=>db.appts.filter(a=>a.pid==pid&&a.status=='Done').map(a=>a.date).sort().at(-1);
const nextVisit=(db,pid)=>{const n=new Date(),t=iso(n),m=n.getHours()*60+n.getMinutes();return db.appts.filter(a=>a.pid==pid&&a.status=='Scheduled'&&!a.allDay&&(a.date>t||a.date==t&&a.start+a.dur>m)).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.start-b.start)[0]};
const stopped=(db,t)=>db.patients.filter(p=>{const l=lastVisit(db,p.id);return activePlan(db,p.id)&&l&&l<=add(t,-6)&&!nextVisit(db,p.id)});
const wa=(phone,text)=>`https://wa.me/91${phone.replace(/\D/g,'').slice(-10)}?text=${encodeURIComponent(text)}`;
const pack=o=>btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,''),unpack=s=>JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));
const EX=[['Pelvic tilt','Lie on your back with knees bent. Gently flatten your lower back into the floor, hold 5 seconds, relax.',2,10],['Knee to chest','Lie on your back. Pull one knee towards your chest, hold 15 seconds, then change legs.',2,5],['Cat and camel','On hands and knees, slowly round your back up, then let it sink down.',2,10],['Bridge','Lie on your back with knees bent. Lift your hips, hold 5 seconds, lower slowly.',3,10],['Chin tuck','Sit tall. Slide your chin straight back, hold 5 seconds, relax.',2,10],['Wall slides','Stand facing a wall. Slide both hands up as far as is comfortable, then down.',2,10],['Straight leg raise','Lie on your back with one knee bent. Lift the straight leg to the height of the other knee, lower slowly.',3,10],['Heel raises','Hold a chair. Rise onto your toes, hold 2 seconds, lower slowly.',3,12]];
/* photos and videos sit in IndexedDB, only their details sit in the main record */
const media={open:()=>new Promise((y,n)=>{const r=indexedDB.open('myozenith-media',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onsuccess=()=>y(r.result);r.onerror=()=>n(r.error)}),
 async tx(mode,f){const d=await media.open();return new Promise((y,n)=>{const t=d.transaction('f',mode),q=f(t.objectStore('f'));t.oncomplete=()=>{d.close();y(q.result)};t.onerror=t.onabort=()=>{d.close();n(t.error)}})},
 put:(k,b)=>media.tx('readwrite',s=>s.put(b,k)),get:k=>media.tx('readonly',s=>s.get(k)),del:k=>media.tx('readwrite',s=>s.delete(k)),
 /* fills every <… data-media="id"> with its file; videos get a moving name mark and no download button */
 async fill(root=document){for(const e of root.querySelectorAll('[data-media]')){const k=+e.dataset.media,mark=e.dataset.mark||'';e.removeAttribute('data-media');const b=await media.get(k).catch(()=>null);if(!b){e.textContent='This file is not on this device';continue}const v=b.type.startsWith('video'),x=document.createElement(v?'video':'img');x.src=URL.createObjectURL(b);if(v){x.controls=true;x.playsInline=true;x.preload='metadata';x.setAttribute('controlslist','nodownload noremoteplayback');x.disablePictureInPicture=true}else x.alt=e.dataset.alt||'';x.draggable=false;x.oncontextmenu=()=>false;e.replaceChildren(x);if(v&&mark){const m=document.createElement('span');m.className='mark';m.textContent=mark;e.append(m)}}}};
const PLACES={home:'Home visit',online:'Online video visit',clinic:'At the clinic',list:'At the clinic, tell me when it opens'},TECH=['Manual therapy','Exercise therapy','Spinal adjustment','Dry needling','Cupping','Kinesio taping'];
/* staff logins. Passwords are kept only as salted hashes. The live version must check them on the server, not in the browser. */
const DH='65a924c69cc8abb7b90d5b8114428cc3380c010530104aff2917d13e5f34538a',loginOf=(db,name)=>{const b=name.toLowerCase().replace(/^dr\.?\s+/,'').replace(/[^a-z\s]/g,'').trim().split(/\s+/).filter(Boolean),x=(b.length>1?b[0]+'.'+b.at(-1):b[0]||'staff');let i=x,n=1;while(db.staff.some(s=>s.login==i))i=x+ ++n;return i};
const hash=async(pw,salt)=>{const e=new TextEncoder(),k=await crypto.subtle.importKey('raw',e.encode(pw),'PBKDF2',false,['deriveBits']);return[...new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:e.encode(salt),iterations:100000},k,256))].map(b=>b.toString(16).padStart(2,'0')).join('')};
const rnd=n=>{const c='abcdefghjkmnpqrstuvwxyzACDEFGHJKLMNPQRTUVWXYZ234679',o=[];while(o.length<n){const b=crypto.getRandomValues(new Uint8Array(1))[0];if(b<c.length*5)o.push(c[b%c.length])}return o.join('')};
/* calendar colours, one per doctor. Records saved with an older design's colours are moved to the new ones. */
const COL=['#17665b','#b0592f','#4f6690','#87517e','#7a6a1e','#a13d52','#3d7489','#6b5747'],OLD=['#2370cd','#c2501a','#00806a','#6a4ce2','#b83280','#7a6200','#37699c','#a33b3b'];
const withStaff=db=>{db.docs.forEach(d=>{const i=OLD.indexOf(d.color);if(i>=0)d.color=COL[i]});db.services||=SERV.map(([name,min,price,cat],i)=>({id:i+1,name,min,price,cat}));db.invoices.forEach(i=>{i.by||='Front desk';i.cat||=i.sale?'Product':'Clinic'});if(!db.staff){db.staff=[];const a=(role,name)=>db.staff.push({id:db.staff.length+1,role,name,login:role=='desk'?'reception':loginOf(db,name),salt:'demo',hash:DH});a('owner',db.docs[0].name);a('desk','Front desk');db.docs.slice(1).forEach(d=>a(String(d.id),d.name));db.staff.forEach((s,i)=>{const d=db.docs.find(d=>d.id==s.role);if(d?.off)s.off=true})}return db};
/* price list. Sample prices: Dr. Shivam sets the real ones in Settings, Services. */
const SERV=[['Manual therapy and exercise, 45 min',45,1000,'Clinic'],['Manual therapy and exercise, 60 min',60,1200,'Clinic'],['Exercise session, 30 min',30,800,'Clinic'],['First assessment',60,1000,'Clinic'],['Home visit, 60 min',60,1500,'Home visit'],['Online visit, 30 min',30,600,'Online']];
/* first=true gives an empty clinic with only Dr. Shivam, as on opening day */
/* mode: 'first' empty opening day, 'team' four doctors, otherwise a busy clinic with just Dr. Shivam and the front desk */
const fresh=mode=>{const first=mode=='first';let o;try{o=JSON.parse(localStorage.getItem(KEY))}catch(e){}const db=seed(mode=='team');db.patients.forEach((p,i)=>{p.source=['Online search','Patient referral','Social media','Doctor referral','Patient referral','Online search','Flyer or offer'][i%7];p.group=['Sports','','Senior citizen','Corporate',''][i%5];if(p.source=='Doctor referral')p.refName='Dr. Sample Referrer';if(p.source=='Patient referral')p.refName=db.patients[(i+3)%db.patients.length].name});if(first){db.docs.length=1;for(const k of['patients','appts','invoices','receipts','rx','plans','pains','exPlans','chats','items'])db[k]=[];db.invNo=db.rctNo=0}if(o){db.media=o.media||[];db.settings=o.settings||{};db.seq=Math.max(db.seq,o.seq)}withStaff(db);save(db);return db};
function seed(team){
 const db={seq:100,invNo:0,rctNo:0,docs:[{id:1,name:'Dr. Shivam Arora',color:COL[0]},{id:2,name:'Dr. Meera Nair',color:COL[1]},{id:3,name:'Dr. Kabir Sethi',color:COL[2]},{id:4,name:'Dr. Riya Kapoor',color:COL[3]}].slice(0,team?4:1),patients:[],appts:[],invoices:[],receipts:[],rx:[],plans:[],files:[],pains:[],exPlans:[],chats:[],log:[],leads:[],msgs:[],moves:[],media:[],settings:{},items:[['Kinesio tape','roll',18,6,350],['Dry needles','box',3,4,0],['Ultrasound gel','bottle',9,3,0],['Knee brace','piece',7,3,850],['Cervical collar','piece',2,3,450],['Resistance band','piece',14,5,300]].map(([name,unit,qty,min,price],i)=>({id:i+1,name,unit,qty,min,price}))};
 const T=iso(new Date()),M=monday(T);
 const P=['Asha Verma,F,1968-04-11,B+,Knee pain','Rohan Bhatia,M,1994-09-02,O+,Lower back pain','Farah Qureshi,F,1987-01-23,A+,Neck pain','Devansh Rao,M,2001-06-15,AB+,Ankle sprain','Sunita Kaul,F,1959-11-30,O-,Frozen shoulder','Imran Shaikh,M,1979-03-08,B-,Sciatica','Pallavi Joshi,F,1990-07-19,A-,Posture correction','Harish Menon,M,1965-12-05,O+,Knee replacement rehab','Tanvi Desai,F,1998-02-27,B+,Tennis elbow','Gurpreet Gill,M,1983-08-14,A+,Slip disc','Leela Thomas,F,1972-05-21,AB-,Vertigo','Nikhil Saxena,M,1996-10-09,O+,Shoulder pain','Kavya Iyer,F,1985-03-17,B+,Neck pain','Mohan Pillai,M,1970-10-02,A+,Knee pain'];
 const bd=[2,8],soon=[0,3];bd.forEach((i,j)=>{const x=P[i].split(',');x[2]=x[2].slice(0,4)+add(T,soon[j]).slice(4).replace('-02-29','-02-28');P[i]=x.join(',')});
 P.forEach((x,i)=>{const[name,gender,dob,blood,complaint]=x.split(',');db.patients.push({id:i+1,code:code(i+1),name,gender,dob,blood,complaint,phone:'55555010'+p2(i+1),alt:'',email:'',area:['Sector 55','Sushant Lok','DLF Phase 1','Sector 55','Sector 46','Sushant Lok','Sector 55','South City','DLF Phase 1','Sector 46','Sector 55','South City','Sector 46','Sushant Lok'][i],address:'',health:['Improving','Improving','Needs review','Healthy'][i%4],since:add(M,-21+i)})});
 const rate=[1000,1200,1000,800];let k=0;
 for(let day=-21;day<6;day++){const date=add(M,day);if(D(date).getDay()==0)continue;
  db.docs.forEach((d,di)=>{const n=team?day<0?2:3:5;for(let j=0;j<n;j++){k++;const pid=team?(di+1)%4+1+4*((j+day+21)%3):k*5%12+1,start=(team?8+j*3+(di+k)%3:8+j*2+(k%4==0?1:0))*60,past=date<T;
   const status=k%11==0?'Cancelled':past&&k%13==0?'Missed':past?'Done':'Scheduled';
   const a={id:id(db),kind:'appt',pid,doc:d.id,date,start,dur:k%5==0?45:60,status};if(clash(db,a))continue;db.appts.push(a);
   if(status=='Done'){const v=SERV[team?[0,1,0,2][di]:k%8==0?4:k%3==0?1:0];invoice(db,pid,d.id,date,v[0],v[2],a.id,{cat:v[3]})}}})}
 [[13,1],[14,team?2:1]].forEach(([pid,dc])=>{[-20,-18,-15,-13].forEach(o=>{const a={id:id(db),kind:'appt',pid,doc:dc,date:add(M,o),start:(!team&&pid==14?20:19)*60,dur:60,status:'Done'};if(D(a.date).getDay()==0)a.date=add(a.date,1);db.appts.push(a);invoice(db,pid,dc,a.date,SERV[0][0],1000,a.id)});db.plans.push({id:id(db),pid,doc:dc,date:add(M,-21),name:pid==13?'Neck pain care':'Knee strength',sessions:10,rate:850,disc:150,svc:1})});
 /* sample package patients get their package discount on every session */
 const PK=[[13,-21],[14,-21],[2,-14],[6,-7],[8,-14]];PK.forEach(([pid,o])=>db.invoices.filter(i=>i.pid==pid&&i.date>=add(M,o)).forEach(i=>{i.disc=150;i.amount-=150}));
 [...db.invoices].sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.id-b.id).forEach((v,i)=>v.no='INV-'+String(i+1).padStart(4,'0'));
 const modes=['UPI','Cash','Card','UPI','Bank transfer'];
 db.patients.forEach((p,i)=>{const inv=db.invoices.filter(x=>x.pid==p.id);const tot=sum(inv,x=>x.amount);if(!tot)return;
  /* one patient has paid for the whole package on the first day */
  if(p.id==13)return void receipt(db,13,add(M,-21),8500,'UPI','Package: Neck pain care');
  const target=[1,1.6,.5,1,.7,1.9,1,1,.4,1.4,1,.8,1.5,.5][i]*tot;let left=Math.round(target/500)*500,j=0;const days=[...new Set(inv.map(x=>x.date))].sort();
  while(left>0){const amt=Math.min(left,j>3?left:[2000,3000,2500,4000][(i+j)%4]);receipt(db,p.id,days[(j*2+i)%days.length],amt,modes[(i+j)%5]);left-=amt;j++}});
 db.receipts.sort((a,b)=>a.date<b.date?-1:1).forEach((r,i)=>r.no='RCT-'+String(i+1).padStart(4,'0'));
 const ev=(doc,date,title,o)=>db.appts.push({id:id(db),kind:'event',doc,date,title,start:0,dur:60,status:'Scheduled',...o});
 if(team)ev(2,add(M,4),'Leave',{allDay:true,kind:'block'});if(team)ev(3,add(M,1),'Half day, 2nd half',{allDay:true,kind:'block'});
 const n={title:'Vivek (new consultation)',phone:'5555501090',start:18*60};ev(1,T,n.title,n);
 db.rx.push({id:id(db),pid:2,doc:1,date:add(M,-7),complaint:'Lower back pain for 3 weeks, worse after sitting',history:'No surgery. Desk job.',findings:'Reduced lumbar flexion, tight hamstrings',plan:'Core activation, hamstring stretches twice daily, review in 1 week'});
 db.plans.push({id:id(db),pid:2,doc:1,date:add(M,-14),name:'Lower back recovery',sessions:12,rate:850,disc:150,svc:1},{id:id(db),pid:6,doc:1,date:add(M,-7),name:'Sciatica relief',sessions:10,rate:850,disc:150,svc:1},{id:id(db),pid:8,doc:team?3:1,date:add(M,-14),name:'After knee replacement',sessions:20,rate:850,disc:150,svc:1});
 [[2,['b-lower','b-hamL'],[8,7,6,5,4,3]],[6,['b-lower','b-glutR'],[9,8,6,5]],[8,['f-kneeR'],[7,6,6,4,3]],[13,['b-neck','b-shR'],[7,6,5]],[14,['f-kneeL'],[6,6,5]]].forEach(([pid,pts,sc])=>sc.forEach((score,i)=>db.pains.push({id:id(db),pid,doc:team&&{8:3,14:2}[pid]||1,date:add(pid>12?add(M,-13):T,-(sc.length-1-i)*3-1),pts:i>3?pts.slice(0,1):pts,score})));
 [[2,[0,1,2,3]],[8,[6,7]]].forEach(([pid,ex])=>db.exPlans.push({id:id(db),pid,doc:team&&pid==8?3:1,date:add(T,-10),items:ex.map(e=>({ex:e,sets:EX[e][2],reps:EX[e][3]}))}));
 db.chats=[{id:1,name:'Vivek',phone:'5555501090',msgs:[['them','Hello, I have a stiff neck. Can I visit the clinic?'],['ai','Hello Vivek, this is the Myozenith assistant. I can help you book a visit. Would you like to see the free times?']]},
 {id:2,name:'Rohan Bhatia',pid:2,phone:'5555501002',msgs:[['us','Hello Rohan, here are your home exercises from Dr. Shivam Arora.'],['them','Thank you doctor, doing them daily']]},
 {id:3,name:'Farah Qureshi',pid:3,phone:'5555501003',need:true,msgs:[['them','My neck pain is worse since yesterday and my hand feels numb'],['ai','I have passed this to the clinic team and they will call you. If it is severe or getting worse quickly, please go to the nearest hospital or call 112.']]}];
 return db}
let mem;
const save=db=>{mem=db;try{localStorage.setItem(KEY,JSON.stringify(db));return true}catch(e){return false}};
const reset=fresh;const load=()=>{try{const x=localStorage.getItem(KEY);if(x)return mem=withStaff(JSON.parse(x))}catch(e){}if(mem)return mem;const db=withStaff(seed());save(db);return db};
return{price,COL,loginOf,hash,rnd,KEY,iso,D,add,monday,t12,nice,short,rs,age,id,code,sum,bal,due,credit,paidOf,clash,invoice,receipt,used,left,activePlan,lastVisit,nextVisit,stopped,wa,pack,unpack,EX,media,PLACES,TECH,reset,seed,save,load}})();
if(typeof module!='undefined')module.exports=S;
