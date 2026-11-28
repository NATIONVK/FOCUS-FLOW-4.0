import './styles.css';
import { Store } from './store.js';
import { FocusTimer } from './timer.js';
import { syncNativeFocusTimer } from './native-focus-timer.js';
import { Analytics } from './analytics.js';
import { ProductivityIntelligence } from './productivity-intelligence.js';
import { buildVerifiedBackupBlob, inspectBackupFile, getStorageHealth, requestPersistentStorage } from './data-safety.js';
import { renderDailyReflection, bindDailyReflection } from './daily-reflection.js';
import { mountBlackHoleFocus, renderBlackHoleSettings, bindBlackHoleSettings } from './blackhole-focus.js';
import './blackhole-focus.css';
import './blackhole-focus-4.css';
import './cosmic-models.css';
import { mountBlueParticleHeart } from './blue-particle-heart.js';
import './blue-particle-heart.css';
import { mountHeartParticleTheme } from './heart-particle-theme.js';
import './heart-particle-theme.css';

const $ = (s, root=document) => root.querySelector(s);
const esc = (v='') => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = new Store();
let page = 'overview';
let timer = new FocusTimer(store, () => { if ($('#clock')) paintTimer(); });
let selectedSubject = store.data.subjects[0]?.id || '';
let taskFilter = 'all';
let taskSearch = '';
let plannerDay = new Date().getDay();
let dashboardCustomize = false;
let dashboardChartType = store.data.settings.dashboardChartType || 'bar';
let timerScreenActive=false;
let timerTheme=store.data.settings.timerTheme||'blackhole';
let timerRenderInterval=null;
let updateBlackHoleFocus=()=>{};
let unmountBlueParticleHeart=()=>{};
let unmountHeartParticleTheme=()=>{};
function stopTimerRenderLoop(){if(timerRenderInterval!==null){clearInterval(timerRenderInterval);timerRenderInterval=null;}unmountBlueParticleHeart();unmountBlueParticleHeart=()=>{};unmountHeartParticleTheme();unmountHeartParticleTheme=()=>{};}

function paintTimer() {
  const clock=$('#clock'); if(!clock)return;
  const elapsed=Math.floor(timer.elapsed());
  const hours=String(Math.floor(elapsed/3600)).padStart(2,'0');
  const minutes=String(Math.floor(elapsed%3600/60)).padStart(2,'0');
  const seconds=String(elapsed%60).padStart(2,'0');
  // Keep the clock DOM stable: replacing innerHTML every second can trigger
  // WebView layout jitter on mobile. Update only the two text nodes.
  let mainPart=clock.querySelector('.time-main');
  let secondsPart=clock.querySelector('.time-seconds');
  if(!mainPart||!secondsPart){
    clock.replaceChildren();
    mainPart=document.createElement('span');
    mainPart.className='time-main';
    secondsPart=document.createElement('span');
    secondsPart.className='time-seconds';
    clock.append(mainPart,secondsPart);
  }
  mainPart.textContent=`${hours}:${minutes}:`;
  secondsPart.textContent=seconds;
  $('#timerToggle')?.classList.toggle('paused',timer.paused);
  const scene=$('#blackholeScene')||$('#atomicScene')||$('#cosmicScene')||$('#blueHeartScene')||$('#heartParticleScene');
  scene?.classList.toggle('is-paused',timer.paused);
  scene?.style.setProperty('--bh-energy',String(Math.min(1,0.25+elapsed/7200)));
  // Visual energy rises one level every 2 focused minutes (six levels total).
  const level=Math.min(6,Math.floor(elapsed/120)+1);
  scene?.setAttribute('data-focus-level',String(level));
  // Rotate the complete scene palette every 10 minutes. CSS eases each
  // palette shift over 120 seconds, so the transition is never abrupt.
  scene?.setAttribute('data-color-cycle',String(Math.floor(elapsed/600)%6));
  if(scene?.id==='blackholeScene')updateBlackHoleFocus(elapsed,timer.paused);
  if(scene?.id==='atomicScene'){
    const atomic=$('#atomicScene');
    // Keep three electrons permanently mounted: no periodic DOM rebuilds
    // or sudden count changes while the user is focusing.
    const electronCount=3;
    atomic.style.setProperty('--atom-glow',String(Math.min(1,elapsed/3600)));
    atomic.style.setProperty('--atom-electron-count',String(electronCount));
    const orbits=[...atomic.querySelectorAll('.atom-orbit')];
    const radius=Math.min(atomic.clientWidth,atomic.clientHeight)*.175;
    orbits.forEach((orbit,index)=>{
      if(!orbit.querySelector('.electron')){
        const electron=document.createElement('i');
        electron.className='electron '+(['electron-one','electron-two','electron-three'][index%3]);
        electron.dataset.electronIndex=String(index);
        electron.style.setProperty('--electron-angle',['12deg','132deg','252deg'][index%3]);
        electron.style.setProperty('--electron-radius',radius+'px');
        orbit.appendChild(electron);
      }
    });
  }
}

function updateStorageStatus(){
  const status=$('.topbar .status');
  if(status){status.classList.toggle('storage-offline',!store.storageAvailable);status.innerHTML='<i></i> '+(store.storageAvailable?'Local data secured':'Storage unavailable');}
  let warning=$('#storageWarning');
  if(!store.storageAvailable){
    if(!warning){warning=document.createElement('div');warning.id='storageWarning';warning.className='storage-warning';warning.setAttribute('role','alert');$('.topbar')?.after(warning);}
    warning.innerHTML='<div><b>ডেটা নিরাপদে Save হচ্ছে না</b><span>'+esc(store.storageError||'এই ডিভাইসের Browser Storage পাওয়া যাচ্ছে না।')+' · App বন্ধ করলে নতুন পরিবর্তন হারাতে পারে।</span></div><button type="button" class="secondary" id="storageExportBackup">Export backup</button>';
    $('#storageExportBackup')?.addEventListener('click',exportBackup);
  }else if(warning)warning.remove();
}
store.onStorageStatusChange=updateStorageStatus;

function fmt(seconds) {
  const n=Math.max(0,Math.floor(seconds));
  return [Math.floor(n/3600),Math.floor(n%3600/60),n%60].map(x=>String(x).padStart(2,'0')).join(':');
}
function totals() {
  const sessions=store.data.sessions;
  const today=new Date().toDateString();
  const todaySec=sessions.filter(s=>new Date(s.startedAt).toDateString()===today).reduce((a,s)=>a+s.duration,0);
  return {today:todaySec,all:sessions.reduce((a,s)=>a+s.duration,0),count:sessions.length};
}
function nav() {
  return ['overview','dashboard','subjects','tasks','planner','notes','history','statistics','settings'].map(p=>`<button class="nav-item ${page===p?'active':''}" data-page="${p}">${p[0].toUpperCase()+p.slice(1)}</button>`).join('');
}
function toast(message,type='info'){let el=document.querySelector('#appToast');if(!el){el=document.createElement('div');el.id='appToast';el.className='app-toast';document.body.appendChild(el);}el.textContent=message;el.dataset.type=type;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),2600);}
function wireDialog(dialog,close,initialFocus){
  const previous=document.activeElement;
  dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
  dialog.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();close(null);return;}
    if(event.key!=='Tab')return;
    const items=[...dialog.querySelectorAll('button,input,textarea,select,[tabindex]:not([tabindex="-1"])')].filter(el=>!el.disabled&&el.offsetParent!==null);
    if(!items.length){event.preventDefault();return;}
    const first=items[0],last=items[items.length-1];
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  });
  initialFocus?.focus();
  return ()=>{if(previous?.isConnected)previous.focus();};
}
function askText(title,placeholder,initial='',maxLength=300,multiline=false){return new Promise(resolve=>{
  const wrap=document.createElement('div');wrap.className='dialog-backdrop';
  const dialog=document.createElement('form');dialog.className='app-dialog';
  const heading=document.createElement('h3');heading.id='app-dialog-title';heading.textContent=title;dialog.setAttribute('aria-labelledby',heading.id);
  const input=document.createElement(multiline?'textarea':'input');input.className='dialog-input';input.placeholder=placeholder||'';input.value=initial||'';input.maxLength=maxLength;if(multiline)input.rows=7;input.setAttribute('aria-label',title);
  const actions=document.createElement('div');actions.className='dialog-actions';
  const cancel=document.createElement('button');cancel.type='button';cancel.className='secondary';cancel.textContent='Cancel';
  const save=document.createElement('button');save.type='submit';save.className='primary';save.textContent='Save';
  actions.append(cancel,save);dialog.append(heading,input,actions);wrap.append(dialog);document.body.append(wrap);
  let closed=false,restoreFocus=()=>{};
  const finish=value=>{if(closed)return;closed=true;wrap.remove();restoreFocus();resolve(value)};
  restoreFocus=wireDialog(dialog,finish,input);
  cancel.onclick=()=>finish(null);wrap.onclick=e=>{if(e.target===wrap)finish(null)};
  dialog.onsubmit=e=>{e.preventDefault();finish(input.value.trim())};
});}
function askConfirm(message){return new Promise(resolve=>{
  const wrap=document.createElement('div');wrap.className='dialog-backdrop';
  const dialog=document.createElement('div');dialog.className='app-dialog';
  const h=document.createElement('h3');h.id='app-dialog-title';h.textContent='Are you sure?';dialog.setAttribute('aria-labelledby',h.id);
  const p=document.createElement('p');p.textContent=message;
  const actions=document.createElement('div');actions.className='dialog-actions';
  const no=document.createElement('button');no.type='button';no.className='secondary';no.textContent='Cancel';
  const yes=document.createElement('button');yes.type='button';yes.className='primary';yes.textContent='Continue';
  actions.append(no,yes);dialog.append(h,p,actions);wrap.append(dialog);document.body.append(wrap);
  let closed=false,restoreFocus=()=>{};
  const finish=value=>{if(closed)return;closed=true;wrap.remove();restoreFocus();resolve(value)};
  restoreFocus=wireDialog(dialog,finish,no);
  no.onclick=()=>finish(false);yes.onclick=()=>finish(true);wrap.onclick=e=>{if(e.target===wrap)finish(false)};
});}
function mobileNav(){const primary=['overview','subjects','tasks'];const extra=['dashboard','planner','notes','history','statistics','settings'];const labels={overview:'Home',subjects:'Subjects',tasks:'Tasks'};return primary.map(p=>'<button class="mobile-tab '+(page===p?'active':'')+'" data-page="'+p+'"><span>'+(labels[p]==='Home'?'⌂':labels[p]==='Subjects'?'◈':'✓')+'</span><small>'+labels[p]+'</small></button>').join('')+'<button class="mobile-tab '+(extra.includes(page)?'active':'')+'" id="moreNavToggle"><span>•••</span><small>More</small></button><div class="mobile-more" id="mobileMore" hidden>'+extra.map(p=>'<button data-page="'+p+'">'+p[0].toUpperCase()+p.slice(1)+'</button>').join('')+'</div>';}
function render() {
  const t=totals(), subjects=store.data.subjects;
  $('#app').innerHTML=`
  <div class="shell">
    <aside class="sidebar"><div class="brand"><img class="brand-logo" src="./icon.svg" alt="FOCUS FLOW logo"><div>FOCUS <b>FLOW</b><small>YOUR SPACE TO GROW</small></div></div>
      <nav>${nav()}</nav><div class="side-foot"><i class="online-dot"></i> OFFLINE FIRST<br><small>NATIONVK · FOCUS FLOW 5.1</small></div></aside><nav class="mobile-nav">${mobileNav()}</nav>
    <main class="main">
      <header class="topbar"><div class="topbar-brand"><img src="./icon.svg" alt="Focus Flow logo" class="topbar-logo"><div><span class="eyebrow">YOUR PERSONAL STUDY OS</span><h1>${page==='overview'?'Overview':page==='dashboard'?'Dashboard':page[0].toUpperCase()+page.slice(1)}</h1></div></div><div class="status ${store.storageAvailable?'':'storage-offline'}"><i></i> ${store.storageAvailable?'Local data secured':'Storage unavailable'}</div></header>
      ${page==='overview'?overview(t,subjects):page==='dashboard'?dashboardPage(t,subjects):page==='subjects'?subjectPage(subjects):page==='tasks'?taskPage():page==='planner'?plannerPage():page==='notes'?notesPage():page==='history'?historyPage():page==='statistics'?statisticsPage():settingsPage()}
    </main>
  </div>`;
  if(page==='overview') applyDashboardLayout();
  bind();
  updateStorageStatus();
}
const DASH_WIDGETS=[['hero','Welcome'],['kpis','Quick stats'],['week','Weekly focus & plan'],['month','Monthly progress'],['insights','Smart insights'],['lower','Subjects & tasks'],['recent','Recent sessions']];
function applyDashboardLayout(){
  const main=$('.main');if(!main)return;
  const widgets=[...main.querySelectorAll('[data-dashboard-widget]')];
  const settings=store.data.settings.dashboardLayout||{order:[],hidden:[]};
  const order=[...settings.order.filter(id=>DASH_WIDGETS.some(x=>x[0]===id)),...DASH_WIDGETS.map(x=>x[0]).filter(id=>!settings.order.includes(id))];
  order.forEach(id=>{const el=widgets.find(x=>x.dataset.dashboardWidget===id);if(el)main.appendChild(el);});
  const hidden=new Set(settings.hidden||[]);
  widgets.forEach(el=>{el.hidden=hidden.has(el.dataset.dashboardWidget);});
  const toolbar=document.createElement('section');toolbar.className='dash-custom-toolbar';
  toolbar.innerHTML='<div><b>Dashboard layout</b><small>Arrange your cards and hide the ones you do not need.</small></div><button class="dash-custom-toggle" id="customizeDashboard">'+(dashboardCustomize?'Done':'Customize')+'</button>';
  if(dashboardCustomize){
    const restore=document.createElement('div');restore.className='dash-restore-list';
    (settings.hidden||[]).forEach(id=>{const item=DASH_WIDGETS.find(x=>x[0]===id);if(item){const b=document.createElement('button');b.className='dash-restore-btn';b.dataset.restoreWidget=id;b.textContent='+ '+item[1];restore.appendChild(b);}});
    toolbar.appendChild(restore);
    widgets.forEach(el=>{
      if(hidden.has(el.dataset.dashboardWidget))return;
      const id=el.dataset.dashboardWidget;const title=DASH_WIDGETS.find(x=>x[0]===id)?.[1]||id;
      const controls=document.createElement('div');controls.className='dash-widget-controls';
      controls.innerHTML='<span>'+title+'</span><button type="button" data-dash-move="-1" aria-label="Move '+title+' up">↑</button><button type="button" data-dash-move="1" aria-label="Move '+title+' down">↓</button><button type="button" data-dash-hide="'+id+'">Hide</button>';
      el.prepend(controls);
    });
  }
  const header=main.querySelector('.topbar');header?.after(toolbar);
}
function saveDashboardLayout(order,hidden){store.setDashboardLayout({order,hidden});}

function renderTimerThemePicker(){
 const themes=[['blackhole','Black Hole','Event horizon · gravitational waves','theme-preview-blackhole','<i></i>'],['atomic','Atomic System','Stable nucleus · electron orbits','theme-preview-atomic','<i></i><i></i><i></i>'],['spiral','Spiral Galaxy','Slow rotation · luminous star arms','theme-preview-spiral','<i></i><i></i><i></i>'],['binary','Binary Star','Dual stars · orbital mechanics','theme-preview-binary','<i></i><i></i>'],['blueheart','Blue Particle Heart','Electric blue particles · heartbeat','theme-preview-blueheart','<i></i>'],['heartparticle','Heart Particle','Living particles · smooth color cycle','theme-preview-heartparticle','<i></i>']];
 const label={blackhole:'BLACK HOLE',atomic:'ATOMIC SYSTEM',spiral:'SPIRAL GALAXY',binary:'BINARY STAR',blueheart:'BLUE PARTICLE HEART',heartparticle:'HEART PARTICLE'};
 return '<section class="timer-theme-picker theme-gallery" aria-label="Choose your focus environment"><div class="theme-gallery-heading"><div><span class="eyebrow">PERSONALIZE YOUR FOCUS</span><h3>Choose your universe</h3><p>Switch the visual environment without changing your focus session or study data.</p></div><span class="theme-current"><i></i> '+(label[timerTheme]||'BLACK HOLE')+' ACTIVE</span></div><div class="timer-theme-options">'+themes.map(([id,name,desc,preview,art])=>'<button type="button" class="timer-theme-option theme-option-'+id+' '+(timerTheme===id?'active':'')+'" data-timer-theme="'+id+'" aria-pressed="'+(timerTheme===id)+'"><span class="theme-preview '+preview+'">'+art+'</span><span class="theme-option-copy"><b>'+name+'</b><small>'+desc+'</small></span><span class="theme-selected-mark">✓</span></button>').join('')+'</div></section>';
}
function overview(t,subjects) {
  const sessions=store.data.sessions;
  const week=Analytics.weekly(sessions);
  const goal=Math.max(1,Number(store.data.settings.dailyGoalMinutes)||120)*60;
  const progress=Math.min(100,Math.round(t.today/goal*100));
  const remaining=Math.max(0,goal-t.today);
  const streak=Analytics.streak(sessions,goal/60);
  const today=new Date();
  const todayKey=today.toDateString();
  const todayTasks=store.data.tasks.filter(x=>!x.done);
  const overdue=todayTasks.filter(x=>x.dueDate&&x.dueDate<Analytics.dateKey(today));
  const completed=store.data.tasks.filter(x=>x.done).length;
  const todayPlans=(store.data.plans||[]).filter(p=>p.weekday===today.getDay());
  const plannedMinutes=todayPlans.reduce((n,p)=>n+p.minutes,0);
  const actualPlanned=todayPlans.length?sessions.filter(s=>new Date(s.startedAt).toDateString()===todayKey&&todayPlans.some(p=>p.subjectId===s.subjectId)).reduce((n,s)=>n+s.duration,0):0;
  const planProgress=plannedMinutes?Math.min(100,Math.round(actualPlanned/(plannedMinutes*60)*100)):0;
  const subjectStats=subjects.map(s=>({subject:s,seconds:Analytics.subjectSeconds(sessions,s.id)})).sort((a,b)=>b.seconds-a.seconds);
  const topSubject=subjectStats[0];
  const maxSubject=Math.max(1,...subjectStats.map(x=>x.seconds));
  const weekTotal=week.reduce((n,d)=>n+d.seconds,0);
  const goalDays=week.filter(d=>d.seconds>=goal).length;
  const monthDays=Analytics.monthlyDays(sessions,today.getFullYear(),today.getMonth(),today);
  const monthTotal=Analytics.monthly(sessions,today.getFullYear(),today.getMonth());
  const monthTarget=goal*monthDays.length;
  const monthProgress=monthTarget?Math.min(100,Math.round(monthTotal/monthTarget*100)):0;
  const monthConsistency=Analytics.consistency(sessions,goal/60,today);
  const monthStartOffset=new Date(today.getFullYear(),today.getMonth(),1).getDay();
  const activeDays=week.filter(d=>d.seconds>0).length;
  const timeBuckets=[{label:'Morning',range:'05:00–11:59',test:h=>h>=5&&h<12,seconds:0},{label:'Afternoon',range:'12:00–16:59',test:h=>h>=12&&h<17,seconds:0},{label:'Evening',range:'17:00–21:59',test:h=>h>=17&&h<22,seconds:0},{label:'Night',range:'22:00–04:59',test:h=>h>=22||h<5,seconds:0}];
  sessions.forEach(s=>{const hour=new Date(s.startedAt).getHours();const bucket=timeBuckets.find(x=>x.test(hour));if(bucket)bucket.seconds+=Math.max(0,Number(s.duration)||0);});
  const bestPeriod=[...timeBuckets].sort((a,b)=>b.seconds-a.seconds)[0];
  const hasTimePattern=bestPeriod?.seconds>0;
  const subjectShare=topSubject&&t.all?Math.round(topSubject.seconds/t.all*100):0;
  const bestDay=week.reduce((a,b)=>b.seconds>a.seconds?b:a,week[0]||{label:'—',seconds:0});
  const recent=[...sessions].sort((a,b)=>new Date(b.startedAt)-new Date(a.startedAt)).slice(0,3);
  const taskPriorityRank={high:0,medium:1,low:2};
  const nextTasks=[...todayTasks].sort((a,b)=>(a.dueDate||'9999').localeCompare(b.dueDate||'9999')||(taskPriorityRank[a.priority||'medium']-taskPriorityRank[b.priority||'medium'])||a.title.localeCompare(b.title)).slice(0,4);
  const greeting=today.getHours()<12?'Good morning':today.getHours()<17?'Good afternoon':'Good evening';
  const coachSubject=topSubject?.seconds?topSubject.subject:(subjects.find(s=>s.id===selectedSubject)||subjects[0]);
  const coachMinutes=remaining>50*60?50:25;
  const coachTask=nextTasks[0];
  return `
  <section class="dash-hero" data-dashboard-widget="hero">
    <div class="dash-hero-copy"><span class="eyebrow">YOUR PERSONAL STUDY OS · ${today.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})}</span><h2>${greeting}. <em>Ready to focus?</em></h2><p>Small, consistent sessions build remarkable progress. Make this session count.</p>
      ${renderTimerThemePicker()}<div class="dash-actions"><button class="primary" id="startFocus">▶ Start focus session</button><button class="dash-secondary" data-page="planner">View today's plan ↗</button></div>
      <div class="dash-hero-meta"><span><i class="online-dot"></i> Offline-first · Your data stays on this device</span><span>🔥 ${streak} day streak</span></div>
    </div>
    <div class="dash-goal-ring" role="progressbar" aria-label="Daily focus goal" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}" aria-valuetext="${progress}% of daily goal; ${fmt(t.today)} focused" style="--goal-progress:${progress}%"><div><strong>${progress}%</strong><small>DAILY GOAL</small><span>${fmt(remaining)} left</span></div></div>
  </section>
  <section class="focus-coach-card" aria-labelledby="focusCoachTitle">
    <div class="focus-coach-orb" aria-hidden="true">✦</div>
    <div class="focus-coach-copy">
      <span class="eyebrow">FOCUS FLOW · SMART NEXT STEP</span>
      <h3 id="focusCoachTitle">Your next move</h3>
      <p>${coachTask?'Start with “'+esc(coachTask.title)+'”':'Build momentum with one distraction-free study block.'} ${coachSubject?'Suggested subject: <b>'+esc(coachSubject.name)+'</b>.':'Choose a subject to begin.'}</p>
      <div class="focus-coach-meta"><span>◷ ${coachMinutes}-minute focus suggestion</span><span>◎ ${fmt(remaining)} daily goal remaining</span></div>
    </div>
    ${coachSubject?'<button type="button" class="focus-coach-start" data-focus-coach-start="'+esc(coachSubject.id)+'">Start this focus ↗</button>':'<button type="button" class="focus-coach-start" data-page="subjects">Add a subject ↗</button>'}
  </section>
  ${renderDailyReflection(store, esc)}
  <section class="dash-kpis" data-dashboard-widget="kpis">
    <article class="dash-kpi"><span class="kpi-icon violet">◷</span><div><small>FOCUS TODAY</small><strong>${(t.today/3600).toFixed(1)} <i>hrs</i></strong><span>${fmt(t.today)} focused</span></div></article>
    <article class="dash-kpi"><span class="kpi-icon mint">◎</span><div><small>THIS WEEK</small><strong>${(weekTotal/3600).toFixed(1)} <i>hrs</i></strong><span>Last 7 days</span></div></article>
    <article class="dash-kpi"><span class="kpi-icon amber">✓</span><div><small>TASKS LEFT</small><strong>${todayTasks.length}</strong><span>${overdue.length?overdue.length+' overdue':'Stay on track'}</span></div></article>
    <article class="dash-kpi"><span class="kpi-icon blue">✦</span><div><small>ALL-TIME SESSIONS</small><strong>${t.count}</strong><span>${(t.all/3600).toFixed(1)} total hours</span></div></article>
  </section>
  <section class="dash-main-grid" data-dashboard-widget="week">
    <article class="panel dash-week-panel"><div class="panel-head"><div><span class="eyebrow">CONSISTENCY TRACKER</span><h3>Your focus rhythm</h3></div><span class="dash-period">LAST 7 DAYS</span></div>
      <div class="dash-week-summary"><div><strong>${(weekTotal/3600).toFixed(1)}h</strong><small>Total focused this week</small></div><div><strong>${(weekTotal/7/3600).toFixed(1)}h</strong><small>Daily average</small></div><div><strong>${goalDays}/7</strong><small>Daily goals met</small></div><div><strong>${bestDay.seconds?bestDay.label:'—'}</strong><small>Most productive day</small></div></div>
      <div class="dash-chart" role="img" aria-label="Daily focus hours: ${week.map(d=>`${d.label} ${(d.seconds/3600).toFixed(1)} hours`).join(", ")}">${week.map(d=>{const h=(d.seconds/3600).toFixed(1);const height=d.seconds?Math.max(5,Math.round(d.seconds/Math.max(1,...week.map(x=>x.seconds))*100)):0;return `<div class="dash-chart-col"><span class="dash-chart-value">${h==='0.0'?'':h+'h'}</span><div class="dash-chart-track ${d.seconds>=goal?'goal-met':''}"><i style="height:${height}%"></i></div><small>${d.label}</small></div>`}).join('')}</div>
      <div class="dash-chart-foot"><span><i></i> Daily focus time · ${activeDays}/7 active days</span><button class="text-btn" data-page="statistics">Full analytics ↗</button></div>
    </article>
    <article class="panel dash-plan-panel"><div class="panel-head"><div><span class="eyebrow">TODAY'S ROADMAP</span><h3>Study plan</h3></div><button class="text-btn" data-page="planner">Manage ↗</button></div>
      ${todayPlans.length?`<div class="dash-plan-progress"><div><b>${fmt(actualPlanned)}</b><span> / ${fmt(plannedMinutes*60)} planned</span><strong>${planProgress}%</strong></div><div class="progress-track" role="progressbar" aria-label="Today study plan progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${planProgress}"><i style="width:${planProgress}%"></i></div></div><div class="dash-plan-list">${todayPlans.slice(0,4).map(p=>{const s=subjects.find(x=>x.id===p.subjectId);return `<div class="dash-plan-item"><i style="background:${esc(s?.color||'#8b7cff')}"></i><span>${esc(store.subjectName(p.subjectId))}</span><b>${p.minutes}m</b><button data-start-plan="${p.id}" aria-label="Start ${esc(store.subjectName(p.subjectId))}">Start</button></div>`}).join('')}</div>`:'<div class="dash-empty"><span>◷</span><b>No study blocks planned</b><small>Give your day a simple structure.</small><button class="primary" data-page="planner">Create today’s plan</button></div>'}
    </article>
  </section>
  <section class="panel dash-month-panel" data-dashboard-widget="month">
    <div class="panel-head"><div><span class="eyebrow">MONTHLY PERFORMANCE</span><h3>${today.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</h3></div><span class="dash-period">${monthDays.length} DAYS ELAPSED</span></div>
    <div class="dash-month-metrics">
      <div><strong>${(monthTotal/3600).toFixed(1)}h</strong><small>Focused this month</small></div>
      <div><strong>${monthProgress}%</strong><small>Monthly goal progress</small></div>
      <div><strong>${monthConsistency.score}/100</strong><small>Consistency score</small></div>
    </div>
    <div class="dash-month-track" role="progressbar" aria-label="Monthly focus goal progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${monthProgress}"><i style="width:${monthProgress}%"></i></div>
    <div class="dash-heatmap-head"><b>Study calendar</b><span>Gold = daily goal reached</span></div>
    <div class="dash-heatmap" role="img" aria-label="Monthly study calendar. ${monthConsistency.met} of ${monthConsistency.elapsed} elapsed days met the daily goal.">${[...Array(monthStartOffset).fill(null),...monthDays].map(d=>d?`<span class="dash-heat-cell ${d.seconds>=goal?'met':d.seconds>0?'partial':'empty'}" title="${d.key}: ${fmt(d.seconds)} focused" aria-label="${d.key}: ${fmt(d.seconds)} focused">${d.day}</span>`:`<span class="dash-heat-cell blank" aria-hidden="true"></span>`).join('')}</div>
    <p class="dash-insight-note">${monthConsistency.met} goal days out of ${monthConsistency.elapsed} elapsed days this month. Score = goal days ÷ elapsed days; it updates as the month progresses.</p>
  </section>
  <section class="panel dash-insights-panel" data-dashboard-widget="insights">
    <div class="panel-head"><div><span class="eyebrow">YOUR STUDY PATTERNS</span><h3>Smart productivity insights</h3></div><span class="dash-period">BASED ON YOUR SESSIONS</span></div>
    <div class="dash-insights-grid">
      <div class="dash-insight-card"><span class="dash-insight-icon">◷</span><small>YOUR PEAK PERIOD</small><strong>${hasTimePattern?bestPeriod.label:'Not enough data'}</strong><span>${hasTimePattern?bestPeriod.range+' · '+(bestPeriod.seconds/3600).toFixed(1)+'h recorded':'Complete sessions to discover your strongest time'}</span></div>
      <div class="dash-insight-card"><span class="dash-insight-icon">✦</span><small>TOP SUBJECT</small><strong>${topSubject&&topSubject.seconds?esc(topSubject.subject.name):'No sessions yet'}</strong><span>${topSubject&&topSubject.seconds?subjectShare+'% of all recorded focus time':'Start a session to build your subject profile'}</span></div>
      <div class="dash-insight-card"><span class="dash-insight-icon">▥</span><small>AVERAGE ON ACTIVE DAYS</small><strong>${activeDays?(weekTotal/activeDays/3600).toFixed(1)+'h':'—'}</strong><span>${activeDays?activeDays+' active days in the last 7':'No focus time recorded this week'}</span></div>
    </div>
    <p class="dash-insight-note">Insights use your saved session start times and durations on this device. They describe your recorded history, not a prediction.</p>
  </section>
  <section class="dash-lower-grid" data-dashboard-widget="lower">
    <article class="panel"><div class="panel-head"><div><span class="eyebrow">YOUR LEARNING AREAS</span><h3>Subject breakdown</h3></div><button class="text-btn" data-page="subjects">All subjects ↗</button></div>
      <div class="dash-subject-list">${subjectStats.slice(0,5).map(({subject,seconds})=>`<div class="dash-subject"><div class="dash-subject-heading"><span><i style="background:${esc(subject.color)}"></i><b>${esc(subject.name)}</b></span><strong>${(seconds/3600).toFixed(1)}h</strong></div><div class="progress-track" role="progressbar" aria-label="${esc(subject.name)} focus share" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(seconds/maxSubject*100)}"><i style="width:${Math.round(seconds/maxSubject*100)}%;background:${esc(subject.color)}"></i></div></div>`).join('')||'<p class="muted">Add a subject to see your learning breakdown.</p>'}</div>
      ${topSubject&&topSubject.seconds?'<div class="dash-insight">✦ Most studied: <b>'+esc(topSubject.subject.name)+'</b> · '+(topSubject.seconds/3600).toFixed(1)+' hours recorded</div>':''}
    </article>
    <article class="panel"><div class="panel-head"><div><span class="eyebrow">STAY IN CONTROL</span><h3>Task priorities</h3></div><button class="text-btn" data-page="tasks">View all ↗</button></div>
      <div class="dash-task-summary"><div><strong>${todayTasks.length}</strong><small>Remaining</small></div><div><strong>${completed}</strong><small>Completed</small></div><div><strong>${overdue.length}</strong><small>Overdue</small></div></div>
      <div class="dash-task-list">${nextTasks.map(x=>`<label class="dash-task-row"><input type="checkbox" data-task="${x.id}"><span>${esc(x.title)}<small>${x.dueDate?'Due '+new Date(x.dueDate+'T00:00:00').toLocaleDateString():'No deadline'}</small></span><i class="priority ${x.priority||'medium'}">${(x.priority||'medium').toUpperCase()}</i></label>`).join('')||'<p class="muted">You are all caught up. Add a task when you need one.</p>'}</div>
      <button class="dash-add-task" id="addTask">＋ Add a task</button>
    </article>
  </section>
  <section class="panel dash-recent-panel" data-dashboard-widget="recent"><div class="panel-head"><div><span class="eyebrow">YOUR RECENT WINS</span><h3>Latest focus sessions</h3></div><button class="text-btn" data-page="history">Study history ↗</button></div>
    <div class="dash-recent-list">${recent.map(s=>`<div class="dash-recent-row"><span class="dash-recent-icon">◷</span><div><b>${esc(store.subjectName(s.subjectId))}</b><small>${new Date(s.startedAt).toLocaleString()}</small></div><strong>${fmt(s.duration)}</strong></div>`).join('')||'<p class="muted">Your completed focus sessions will appear here.</p>'}</div>
  </section>`;
}
function dashboardInsights(sessions,subjectData){
  const goal=store.data.settings.dailyGoalMinutes||120;
  const streak=Analytics.streak(sessions,goal);
  const consistency=Analytics.consistency(sessions,goal);
  const comparison=Analytics.periodComparison(sessions);
  const trend=value=>value===null?'—':(value>0?'+':'')+value+'%';
  const tone=value=>value===null?'neutral':value>0?'positive':value<0?'negative':'neutral';
  const top=subjectData[0];
  const ranking=subjectData.slice(0,5).map((item,index)=>'<div class="ranking-row"><span class="rank-number">'+(index+1)+'</span><span class="ranking-name">'+esc(item.name)+'</span><span class="ranking-track"><i style="width:'+Math.max(3,item.share)+'%;background:'+esc(item.color)+'"></i></span><b>'+(item.seconds/3600).toFixed(1)+'h</b></div>').join('');
  return '<section class="panel dashboard-insights-panel"><div class="panel-head"><div><span class="eyebrow">SMART PRODUCTIVITY INSIGHTS</span><h3>Your study intelligence</h3></div><span class="muted">Daily goal · '+goal+' min</span></div>'+
    '<div class="insight-grid"><article class="insight-card"><span class="insight-icon">🔥</span><small>STUDY STREAK</small><strong>'+streak+' days</strong><span>'+(streak?'Keep the momentum going':'Start a new streak today')+'</span></article>'+
    '<article class="insight-card"><span class="insight-icon">🎯</span><small>MONTHLY CONSISTENCY</small><strong>'+consistency.score+'%</strong><span>'+consistency.met+'/'+consistency.elapsed+' goal days completed</span></article>'+
    '<article class="insight-card"><span class="insight-icon">🏆</span><small>TOP SUBJECT</small><strong>'+(top?esc(top.name):'—')+'</strong><span>'+(top?(top.seconds/3600).toFixed(1)+'h · '+top.share+'% of focus time':'Record a session to rank subjects')+'</span></article></div>'+
    '<div class="comparison-grid"><div><b>Weekly comparison</b><span>'+(comparison.week.current/3600).toFixed(1)+'h <small>vs '+(comparison.week.previous/3600).toFixed(1)+'h previous 7 days</small></span><em class="'+tone(comparison.week.change)+'">'+trend(comparison.week.change)+'</em></div>'+
    '<div><b>Monthly comparison</b><span>'+(comparison.month.current/3600).toFixed(1)+'h <small>vs '+(comparison.month.previous/3600).toFixed(1)+'h previous period</small></span><em class="'+tone(comparison.month.change)+'">'+trend(comparison.month.change)+'</em></div></div>'+
    (ranking?'<div class="subject-ranking"><b>Subject performance ranking</b>'+ranking+'</div>':'')+'</section>';
}

function dashboardPage(t,subjects){
  const sessions=store.data.sessions,week=Analytics.weekly(sessions),total=week.reduce((n,d)=>n+d.seconds,0);
  const taskTotal=store.data.tasks.length,taskDone=store.data.tasks.filter(x=>x.done).length,taskPct=taskTotal?Math.round(taskDone/taskTotal*100):0;
  const subjectData=Analytics.subjectRanking(sessions,subjects);
  const max=Math.max(1,...week.map(x=>x.seconds));
  const points=week.map((d,i)=>({x:40+i*85,y:170-(d.seconds/max)*125,label:d.label,value:d.seconds}));
  const line=points.map((p,i)=>(i?'L':'M')+` ${p.x} ${p.y}`).join(' ');
  const pieTotal=Math.max(1,subjectData.reduce((n,x)=>n+x.seconds,0));let pieAt=0;
  const pieStops=subjectData.map(x=>{const from=pieAt;pieAt+=x.seconds/pieTotal*100;return `${x.color} ${from}% ${pieAt}%`;}).join(',');
  const chart=dashboardChartType==='pie'
    ? `<div class="dash-pie-layout"><div class="dash-pie" style="background:conic-gradient(${pieStops||'#34394b 0 100%'})"></div><div class="dash-pie-legend">${subjectData.map(x=>`<div><i style="background:${esc(x.color)}"></i><span>${esc(x.name)}</span><b>${(x.seconds/3600).toFixed(1)}h</b></div>`).join('')||'<small class="muted">No subject sessions yet</small>'}</div></div>`
    : dashboardChartType==='line'||dashboardChartType==='area'
      ? `<svg class="dashboard-svg" viewBox="0 0 640 210" role="img" aria-label="Daily focus time line chart">${[45,85,125,165].map(y=>`<line x1="30" y1="${y}" x2="620" y2="${y}" class="chart-gridline"/>`).join('')}${dashboardChartType==='area'?`<path d="${line} L 550 180 L 40 180 Z" class="chart-area"/>`:''}<path d="${line}" class="chart-line"/>${points.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="5" class="chart-point"><title>${p.label}: ${(p.value/3600).toFixed(2)} hours</title></circle><text x="${p.x}" y="202" text-anchor="middle" class="chart-label">${p.label}</text>`).join('')}</svg>`
      : `<div class="dashboard-bars">${week.map(d=>`<div class="dashboard-bar-col"><b>${d.seconds?(d.seconds/3600).toFixed(1)+'h':''}</b><div><i style="height:${Math.max(3,d.seconds/max*100)}%"></i></div><small>${d.label}</small></div>`).join('')}</div>`;
  return `<section class="dash-hero dashboard-hero"><div class="dash-hero-copy"><span class="eyebrow">FOCUS FLOW ANALYTICS</span><h2>Your <em>Dashboard.</em></h2><p>A dedicated view of your focus patterns, subject distribution and task completion.</p><div class="dash-hero-meta"><span>Updated from your on-device records</span></div></div><div class="dash-goal-ring" style="--goal-progress:${taskPct}%" role="progressbar" aria-valuenow="${taskPct}" aria-valuemin="0" aria-valuemax="100"><div><strong>${taskPct}%</strong><small>TASKS DONE</small><span>${taskDone}/${taskTotal} tasks</span></div></div></section>
  <section class="dash-kpis"><article class="dash-kpi"><span class="kpi-icon violet">◷</span><div><small>FOCUS TODAY</small><strong>${(t.today/3600).toFixed(1)} <i>hrs</i></strong><span>${fmt(t.today)}</span></div></article><article class="dash-kpi"><span class="kpi-icon mint">◎</span><div><small>LAST 7 DAYS</small><strong>${(total/3600).toFixed(1)} <i>hrs</i></strong><span>Weekly focus time</span></div></article><article class="dash-kpi"><span class="kpi-icon amber">✓</span><div><small>TASK COMPLETION</small><strong>${taskPct}%</strong><span>${taskDone} completed · ${taskTotal-taskDone} left</span></div></article><article class="dash-kpi"><span class="kpi-icon blue">✦</span><div><small>SESSIONS</small><strong>${t.count}</strong><span>${(t.all/3600).toFixed(1)} total hours</span></div></article></section>
  <section class="panel dashboard-chart-panel"><div class="panel-head"><div><span class="eyebrow">VISUAL ANALYTICS</span><h3>Charts & performance</h3></div><select id="dashboardChartType" class="chart-select"><option value="bar" ${dashboardChartType==='bar'?'selected':''}>Bar chart</option><option value="line" ${dashboardChartType==='line'?'selected':''}>Line chart</option><option value="area" ${dashboardChartType==='area'?'selected':''}>Area chart</option><option value="pie" ${dashboardChartType==='pie'?'selected':''}>Pie chart · Subjects</option></select></div><p class="muted">Weekly focus trend and subject-wise time distribution.</p>${chart}</section>
  <section class="panel dashboard-task-panel"><div class="panel-head"><div><span class="eyebrow">GOALS IN MOTION</span><h3>Task completion</h3></div><button class="text-btn" data-page="tasks">Manage tasks ↗</button></div><div class="task-progress-head"><span>${taskDone} completed out of ${taskTotal}</span><b>${taskPct}%</b></div><div class="progress-track task-progress"><i style="width:${taskPct}%"></i></div><div class="dashboard-task-breakdown"><span>Completed <b>${taskDone}</b></span><span>Remaining <b>${taskTotal-taskDone}</b></span></div></section>`+dashboardInsights(sessions,subjectData)+productivityIntelligencePanel(sessions);
}
function productivityIntelligencePanel(sessions){
  const report=ProductivityIntelligence.analyze(sessions,{dailyGoalMinutes:store.data.settings.dailyGoalMinutes,pendingTasks:store.data.tasks.filter(task=>!task.done).length});
  const fmtHours=seconds=>(Math.max(0,seconds)/3600).toFixed(1)+'h';
  const weekday=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const heat=report.heatmap.map(day=>'<span class="intel-day" data-level="'+day.level+'" data-missing="'+day.missing+'" data-future="'+day.future+'" title="'+day.date+': '+Math.round(day.seconds/60)+' focus minutes" aria-label="'+day.date+', '+Math.round(day.seconds/60)+' focus minutes"></span>').join('');
  const recs=report.recommendations.map(item=>'<article class="intel-item"><b>'+esc(item.reason)+'</b><p>'+esc(item.action)+'</p><small>'+esc(item.evidence)+'</small><span class="intel-priority"> · '+esc(item.priority)+' priority</span></article>').join('');
  const dna=report.dna;
  return '<section class="intel-section"><div class="intel-heading"><div><span class="eyebrow">PRODUCTIVITY INTELLIGENCE ENGINE</span><h3>Dashboard 2.0 · Your data, understood</h3></div><small class="muted">Computed locally · '+report.dataQuality.validSessions+' valid sessions</small></div>'+
  '<div class="intel-grid"><article class="intel-card"><small>AVERAGE DAILY FOCUS · 30 DAYS</small><strong>'+fmtHours(report.summary.dailyMeanSeconds)+'</strong><p>Based on the last 30 calendar days</p></article><article class="intel-card"><small>LONGEST FOCUS SESSION</small><strong>'+fmtHours(report.summary.longestSessionSeconds)+'</strong><p>'+report.summary.sessionCount+' recorded sessions</p></article><article class="intel-card"><small>WEEKLY PROJECTION</small><strong>'+fmtHours(report.predictions.weeklySeconds)+'</strong><p>Estimate from elapsed days this week</p></article><article class="intel-card"><small>MONTHLY PROJECTION</small><strong>'+fmtHours(report.predictions.monthlySeconds)+'</strong><p>Estimate from this month\'s daily pace</p></article><article class="intel-card"><small>DAILY TARGET HIT RATE</small><strong>'+report.summary.consistency+'%</strong><p>'+report.summary.goalDays+' of the last 30 days met your daily target</p></article><article class="intel-card"><small>PRODUCTIVITY TREND</small><strong>'+esc(report.predictions.trendLabel.toUpperCase())+'</strong><p>Linear trend estimate: '+report.predictions.trendPerDay+' sec/day</p></article></div>'+
  '<div class="intel-two-col"><section class="intel-panel"><h4>365-day activity heatmap</h4><div class="intel-heatmap" role="group" aria-label="Daily focus activity for '+new Date().getFullYear()+'">'+heat+'</div><div class="intel-legend"><span>Less</span><i></i><i></i><i></i><i></i><span>More · '+report.summary.allSeconds.toLocaleString()+' sec all-time</span></div></section><section class="intel-panel"><h4>Adaptive recommendations</h4><div class="intel-list">'+(recs||'<p class="muted">More recorded activity will unlock recommendations.</p>')+'</div></section></div>'+
  '<section class="intel-panel"><h4>MY PRODUCTIVITY DNA</h4><div class="intel-dna"><div><b>'+dna.consistency+'%</b><small>30-day consistency</small></div><div><b>'+Math.round(dna.averageSessionSeconds/60)+' min</b><small>Average session</small></div><div><b>'+dna.activeDays+'</b><small>Active days this year</small></div><div><b>'+(dna.preferredWeekday===null?'—':weekday[dna.preferredWeekday])+'</b><small>Most productive weekday</small></div><div><b>'+(dna.preferredHour===null?'—':String(dna.preferredHour).padStart(2,'0')+':00')+'</b><small>Most productive start hour</small></div><div><b>'+dna.stability+'/100</b><small>Trend stability indicator</small></div></div><p class="muted">A measurable activity profile, not a personality or health assessment. Predictions are estimates, not guarantees.</p></section></section>';
}
function subjectPage(subjects) {return `<section class="panel"><div class="panel-head"><div><span class="eyebrow">ORGANIZE YOUR LEARNING</span><h3>Subjects</h3></div><button class="primary" id="addSubject">+ New subject</button></div><div class="subject-cards">${subjects.map(s=>`<article class="subject-card"><span class="dot" style="background:${esc(s.color)}"></span><h3>${esc(s.name)}</h3><p>${(Analytics.subjectSeconds(store.data.sessions,s.id)/3600).toFixed(2)} hours focused</p><button class="text-btn" data-edit-subject="${s.id}">Edit</button><button class="text-btn" data-delete-subject="${s.id}">Delete</button></article>`).join('')||'<p class="muted">No subjects yet.</p>'}</div></section>`;}
function taskPage(){
  const tasks=store.data.tasks.filter(x=>taskFilter==='all'||(taskFilter==='active'&&!x.done)||(taskFilter==='done'&&x.done)||(taskFilter==='overdue'&&!x.done&&x.dueDate&&x.dueDate<Analytics.dateKey(new Date())));
  const rank={high:0,medium:1,low:2};
  tasks.sort((a,b)=>(a.done-b.done)||((a.dueDate||'9999').localeCompare(b.dueDate||'9999'))||(rank[a.priority||'medium']-rank[b.priority||'medium']));
  const today=Analytics.dateKey(new Date());
  const progressOf=t=>{const subs=t.subtasks||[];return subs.length?Math.round(subs.filter(x=>x.done).length/subs.length*100):(t.done?100:0)};
  return `<section class="panel"><div class="panel-head"><div><span class="eyebrow">MAKE IT HAPPEN</span><h3>Tasks <small class="task-count">${store.data.tasks.filter(x=>!x.done).length} remaining</small></h3></div><button class="primary" id="addTask">+ Add task</button></div><div class="task-toolbar"><label for="taskSearch">Search tasks</label><input id="taskSearch" type="search" placeholder="Find a task or sub-task…" value="${esc(taskSearch)}" aria-label="Search tasks and sub-tasks"><label for="taskFilter">Show tasks</label><select id="taskFilter"><option value="all" ${taskFilter==='all'?'selected':''}>All tasks</option><option value="active" ${taskFilter==='active'?'selected':''}>Active</option><option value="done" ${taskFilter==='done'?'selected':''}>Completed</option><option value="overdue" ${taskFilter==='overdue'?'selected':''}>Overdue</option></select></div><div class="task-list">${tasks.map(x=>{const due=x.dueDate?new Date(x.dueDate+'T00:00:00').toLocaleDateString():'';const overdue=!x.done&&x.dueDate&&x.dueDate<today;const subs=x.subtasks||[];const pct=progressOf(x);return `<article class="task task-card" data-search="${esc([x.title,...subs.map(st=>st.title)].join(" ").toLocaleLowerCase())}"><div class="task-main"><label><input type="checkbox" data-task="${x.id}" ${x.done?'checked':''}><span class="${x.done?'done':''}">${esc(x.title)}<small class="task-meta"><i class="priority ${x.priority||'medium'}">${(x.priority||'medium').toUpperCase()}</i>${due?'<i class="due '+(overdue?'overdue':'')+'">'+(overdue?'Overdue · ':'Due · ')+due+'</i>':'<i class="due">No deadline</i>'}</small></span></label><div class="task-actions"><button class="text-btn" data-add-subtask="${x.id}">+ Sub-task</button><button class="text-btn" data-edit-task="${x.id}">Edit</button><button class="text-btn" data-delete-task="${x.id}">Delete</button></div></div><div class="task-progress-head"><span>Progress ${subs.length?'· '+subs.filter(st=>st.done).length+'/'+subs.length+' subtasks':''}</span><b>${pct}%</b></div><div class="progress-track task-progress"><i style="width:${pct}%"></i></div>${subs.length?`<div class="subtask-list">${subs.map(st=>`<div class="subtask-row"><label><input type="checkbox" data-subtask-task="${x.id}" data-subtask="${st.id}" ${st.done?'checked':''}><span class="${st.done?'done':''}">${esc(st.title)}</span></label><button type="button" class="text-btn subtask-delete" data-delete-subtask-task="${x.id}" data-delete-subtask="${st.id}" aria-label="Delete sub-task">×</button></div>`).join('')}</div>`:''}</article>`}).join('')||'<p class="muted">No tasks in this view. Add a task or change the filter.</p>'}</div></section>`;
}
function askTaskForm(task=null){return new Promise(resolve=>{const wrap=document.createElement('div');wrap.className='dialog-backdrop';const form=document.createElement('form');form.className='app-dialog task-dialog';const title=document.createElement('h3');title.textContent=task?'Edit task':'Create task';const name=document.createElement('input');name.className='dialog-input';name.placeholder='What do you want to finish?';name.maxLength=300;name.required=true;name.value=task?.title||'';name.setAttribute('aria-label','Task title');const priorityLabel=document.createElement('label');priorityLabel.textContent='Priority';const priority=document.createElement('select');priority.className='dialog-input';priority.setAttribute('aria-label','Priority');[['low','Low'],['medium','Medium'],['high','High']].forEach(([v,l])=>{const o=document.createElement('option');o.value=v;o.textContent=l;priority.append(o)});priority.value=task?.priority||'medium';const dateLabel=document.createElement('label');dateLabel.textContent='Due date (optional)';const date=document.createElement('input');date.type='date';date.className='dialog-input';date.value=task?.dueDate||'';date.setAttribute('aria-label','Due date');const actions=document.createElement('div');actions.className='dialog-actions';const cancel=document.createElement('button');cancel.type='button';cancel.className='secondary';cancel.textContent='Cancel';const save=document.createElement('button');save.type='submit';save.className='primary';save.textContent=task?'Update task':'Add task';actions.append(cancel,save);form.append(title,name,priorityLabel,priority,dateLabel,date,actions);wrap.append(form);document.body.append(wrap);name.focus();const close=v=>{wrap.remove();resolve(v)};cancel.onclick=()=>close(null);wrap.onclick=e=>{if(e.target===wrap)close(null)};form.onsubmit=e=>{e.preventDefault();close({title:name.value.trim(),priority:priority.value,dueDate:date.value})};});}
const WEEKDAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
function plannerPage(){
 const selected=plannerDay;
 const plans=(store.data.plans||[]).filter(p=>p.weekday===selected);
 const today=new Date().getDay();
 const planned=plans.reduce((n,p)=>n+p.minutes,0);
 const todayKey=new Date().toDateString();
 const actual=selected===today?store.data.sessions.filter(s=>new Date(s.startedAt).toDateString()===todayKey&&plans.some(p=>p.subjectId===s.subjectId)).reduce((n,s)=>n+s.duration,0):0;
 const progress=planned?Math.min(100,Math.round(actual/(planned*60)*100)):0;
 const weekStart=new Date();weekStart.setHours(0,0,0,0);weekStart.setDate(weekStart.getDate()-((weekStart.getDay()+6)%7));
 const weekLoad=Array.from({length:7},(_,i)=>{const date=new Date(weekStart);date.setDate(date.getDate()+i);const weekday=date.getDay();const dayPlans=(store.data.plans||[]).filter(p=>p.weekday===weekday);const plannedMinutes=dayPlans.reduce((n,p)=>n+p.minutes,0);const actualSeconds=store.data.sessions.filter(s=>new Date(s.startedAt).toDateString()===date.toDateString()&&dayPlans.some(p=>p.subjectId===s.subjectId)).reduce((n,s)=>n+Math.max(0,Number(s.duration)||0),0);return {weekday,date,plannedMinutes,actualSeconds};});
 const weeklyPlanned=weekLoad.reduce((n,d)=>n+d.plannedMinutes,0);const weeklyActual=weekLoad.reduce((n,d)=>n+d.actualSeconds,0);const weekMax=Math.max(1,...weekLoad.map(d=>Math.max(d.plannedMinutes*60,d.actualSeconds)));
 return `<section class="panel"><div class="panel-head"><div><span class="eyebrow">PLAN YOUR WEEK</span><h3>Weekly study planner</h3></div><button class="primary" id="addPlan">+ Add study block</button></div><section class="planner-week-overview" aria-label="Weekly planned and completed study time"><div class="planner-week-head"><div><span class="eyebrow">WEEK AT A GLANCE</span><h4>Plan vs actual</h4></div><div class="planner-week-totals"><b>${(weeklyPlanned/60).toFixed(1)}h</b><small>planned</small><b>${(weeklyActual/3600).toFixed(1)}h</b><small>focused</small></div></div><div class="planner-week-bars">${weekLoad.map(d=>{const plannedHeight=d.plannedMinutes*60/weekMax*100;const actualHeight=d.actualSeconds/weekMax*100;return `<div class="planner-week-day"><div class="planner-week-bar" title="${WEEKDAYS[d.weekday]}: ${d.plannedMinutes} planned minutes, ${fmt(d.actualSeconds)} focused"><i class="planned" style="height:${Math.max(2,plannedHeight)}%"></i><i class="actual" style="height:${Math.max(0,actualHeight)}%"></i></div><b>${WEEKDAYS[d.weekday].slice(0,2)}</b><small>${d.plannedMinutes?Math.round(d.plannedMinutes/60*10)/10+"h":"—"}</small></div>`}).join("")}</div><div class="planner-week-legend"><span><i class="planned"></i> Planned</span><span><i class="actual"></i> Actual focus</span></div></section><div class="planner-days">${WEEKDAYS.map((d,i)=>`<button class="planner-day ${selected===i?'active':''} ${today===i?'today':''}" data-planner-day="${i}"><b>${d.slice(0,3)}</b><small>${(store.data.plans||[]).filter(p=>p.weekday===i).length} blocks</small></button>`).join('')}</div><div class="planner-summary"><b>${WEEKDAYS[selected]}</b><span>${planned>=60?(planned/60).toFixed(1)+' hours':planned+' minutes'} planned</span></div>${selected===today&&planned?`<div class="planner-progress"><div><b>Today's planned focus</b><strong>${fmt(actual)} / ${fmt(planned*60)} · ${progress}%</strong></div><div class="progress-track"><i style="width:${progress}%"></i></div></div>`:''}<div class="planner-list">${plans.map(p=>`<article class="planner-item"><span class="dot" style="background:${esc(store.data.subjects.find(s=>s.id===p.subjectId)?.color||'#8b7cff')}"></span><div><b>${esc(store.subjectName(p.subjectId))}</b><small>${p.minutes} minutes</small></div><div class="task-actions"><button class="text-btn" data-start-plan="${p.id}">Start</button><button class="text-btn" data-edit-plan="${p.id}">Edit</button><button class="text-btn" data-delete-plan="${p.id}">Remove</button></div></article>`).join('')||'<p class="muted">No study blocks planned for this day. Add one to build your routine.</p>'}</div></section>`;
}
function askPlanForm(plan=null){return new Promise(resolve=>{const wrap=document.createElement('div');wrap.className='dialog-backdrop';const form=document.createElement('form');form.className='app-dialog task-dialog';const h=document.createElement('h3');h.textContent=plan?'Edit study block':'Add study block';const makeSelect=(label,options,value)=>{const l=document.createElement('label');l.textContent=label;const s=document.createElement('select');s.className='dialog-input';options.forEach(([v,t])=>{const o=document.createElement('option');o.value=v;o.textContent=t;s.append(o)});s.value=String(value);form.append(l,s);return s};const day=makeSelect('Weekday',WEEKDAYS.map((d,i)=>[i,d]),plan?.weekday??plannerDay);const subject=makeSelect('Subject',store.data.subjects.map(s=>[s.id,s.name]),plan?.subjectId??store.data.subjects[0]?.id);const l=document.createElement('label');l.textContent='Target duration (minutes)';const mins=document.createElement('input');mins.type='number';mins.min='5';mins.max='1440';mins.step='5';mins.required=true;mins.value=plan?.minutes??60;mins.className='dialog-input';form.append(l,mins);const actions=document.createElement('div');actions.className='dialog-actions';const cancel=document.createElement('button');cancel.type='button';cancel.className='secondary';cancel.textContent='Cancel';const save=document.createElement('button');save.type='submit';save.className='primary';save.textContent=plan?'Update':'Add block';actions.append(cancel,save);form.prepend(h);form.append(actions);wrap.append(form);document.body.append(wrap);mins.focus();const close=v=>{wrap.remove();resolve(v)};cancel.onclick=()=>close(null);wrap.onclick=e=>{if(e.target===wrap)close(null)};form.onsubmit=e=>{e.preventDefault();close({weekday:Number(day.value),subjectId:subject.value,minutes:Number(mins.value)})};});}
function notesPage(){return `<section class="panel"><div class="panel-head"><div><span class="eyebrow">THINK. CAPTURE. REMEMBER.</span><h3>Notes</h3></div><button class="primary" id="addNote">+ New note</button></div><div class="note-list">${store.data.notes.map(n=>`<article class="note"><h3>${esc(n.title)}</h3><p>${esc(n.body)}</p><small>${new Date(n.updatedAt).toLocaleString()}</small><div class="row-actions"><button class="text-btn" data-edit-note="${n.id}">Edit</button><button class="text-btn" data-delete-note="${n.id}">Delete</button></div></article>`).join('')||'<p class="muted">No notes saved yet.</p>'}</div></section>`;}
function historyPage(){return `<section class="panel"><div class="panel-head"><div><span class="eyebrow">EVERY MINUTE COUNTS</span><h3>Study history</h3></div><button class="primary" id="exportData">Export backup</button></div><div class="history-list">${[...store.data.sessions].reverse().map(s=>`<div class="history-row"><div><b>${esc(store.subjectName(s.subjectId))}</b><small>${new Date(s.startedAt).toLocaleString()}</small></div><strong>${fmt(s.duration)}</strong><button class="text-btn" data-delete-session="${s.id}">Delete</button></div>`).join('')||'<p class="muted">Completed sessions will appear here.</p>'}</div></section>`;}
function statisticsPage(){const sessions=store.data.sessions;const month=Analytics.monthly(sessions);const week=Analytics.weekly(sessions);const total=sessions.reduce((n,s)=>n+s.duration,0);return `<section class="stats"><article class="stat"><span>THIS MONTH</span><strong>${(month/3600).toFixed(1)}<small> hrs</small></strong></article><article class="stat"><span>ALL-TIME FOCUS</span><strong>${(total/3600).toFixed(1)}<small> hrs</small></strong></article><article class="stat"><span>COMPLETED SESSIONS</span><strong>${sessions.length}</strong></article><article class="stat"><span>AVERAGE SESSION</span><strong>${sessions.length?(total/sessions.length/60).toFixed(0):0}<small> min</small></strong></article></section><section class="panel"><div class="panel-head"><div><span class="eyebrow">CONSISTENCY</span><h3>Last 7 days</h3></div></div><div class="bars">${week.map(d=>`<div class="bar-wrap"><div class="bar" title="${fmt(d.seconds)}" style="height:${Math.max(4,Math.min(100,d.seconds/3600*12))}%"></div><small>${d.label}</small></div>`).join('')}</div></section><section class="panel"><span class="eyebrow">WHERE YOUR TIME GOES</span><h3>Subject breakdown</h3><div class="subject-list">${store.data.subjects.map(s=>`<div class="subject-row"><span class="dot" style="background:${esc(s.color)}"></span><b>${esc(s.name)}</b><span>${(Analytics.subjectSeconds(sessions,s.id)/3600).toFixed(2)}h</span></div>`).join('')||'<p class="muted">No subjects yet.</p>'}</div></section>`;}
function settingsPage(){return `<section class="panel"><span class="eyebrow">YOUR DATA, YOUR CONTROL</span><h3>Settings & backup</h3>${renderTimerThemePicker()}<p class="muted">Your records are stored locally on this device. Export a verified backup before changing or reinstalling the app.</p><div class="goal-setting"><label for="dailyGoalSelect">Daily study target</label><select id="dailyGoalSelect">${[30,45,60,90,120,150,180,240,300,360,480].map(n=>`<option value="${n}" ${Number(store.data.settings.dailyGoalMinutes)===n?"selected":""}>${n<60?n+" minutes":n/60+" hour"+(n===60?"":"s")}</option>`).join("")}</select><small class="muted">Your dashboard progress and goal streak use this target.</small></div><div class="data-health-panel"><div class="data-health-heading"><b>Device storage health</b><button class="secondary" id="refreshStorageHealth" type="button">Check now</button></div><div id="storageHealthDetails" class="data-health-details" aria-live="polite">Checking local storage…</div><button class="secondary" id="requestPersistentStorage" type="button">Protect local storage</button></div><div class="backup-summary"><b>Backup contents</b><span>${store.data.subjects.length} subjects · ${store.data.sessions.length} sessions · ${store.data.tasks.length} tasks · ${store.data.plans.length} plans · ${store.data.notes.length} notes</span></div><div class="settings-actions"><button class="primary" id="exportData">Create verified backup</button><label class="secondary upload">Preview & restore<input id="importData" type="file" accept="application/json,.json"></label><button class="secondary" id="toggleTheme">Toggle appearance</button></div><p class="muted">Restore validates the backup and asks for confirmation before replacing current study records. Older version-4 JSON backups remain supported.</p><p class="muted">Language preference: English interface foundation. Bangla localization is planned.</p></section>${renderBlackHoleSettings()}`;}
function bind(){
  bindDailyReflection(store, render, toast);
  $('#customizeDashboard')?.addEventListener('click',()=>{dashboardCustomize=!dashboardCustomize;render();});
  $('.main')?.addEventListener('click',e=>{
    const move=e.target.closest('[data-dash-move]');
    const hide=e.target.closest('[data-dash-hide]');
    const restore=e.target.closest('[data-restore-widget]');
    const layout=store.data.settings.dashboardLayout||{order:[],hidden:[]};
    const widgets=[...$('.main').querySelectorAll('[data-dashboard-widget]')];
    const order=widgets.map(x=>x.dataset.dashboardWidget);
    const hidden=[...(layout.hidden||[])];
    if(move){
      const el=move.closest('[data-dashboard-widget]');const index=order.indexOf(el?.dataset.dashboardWidget);const next=index+Number(move.dataset.dashMove);
      if(index<0||next<0||next>=order.length)return;
      [order[index],order[next]]=[order[next],order[index]];
      saveDashboardLayout(order,hidden);render();
    }else if(hide){
      const id=hide.dataset.dashHide;if(!hidden.includes(id))hidden.push(id);
      saveDashboardLayout(order,hidden);render();
    }else if(restore){
      const id=restore.dataset.restoreWidget;saveDashboardLayout(order,hidden.filter(x=>x!==id));render();
    }
  });
  document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>{page=b.dataset.page;render()}));
  document.querySelectorAll('[data-timer-theme]').forEach(b=>b.addEventListener('click',()=>{const next=b.dataset.timerTheme;if(!['blackhole','atomic','spiral','binary','blueheart','heartparticle'].includes(next))return;try{store.setTimerTheme(next);timerTheme=next;render();toast(({atomic:'Atomic System',blackhole:'Black Hole',spiral:'Spiral Galaxy',binary:'Binary Star',blueheart:'Blue Particle Heart',heartparticle:'Heart Particle'}[next])+' selected','success')}catch(error){toast(error.message||'Theme could not be saved','error')}}));
  $('#moreNavToggle')?.addEventListener('click',()=>{const menu=$('#mobileMore');menu.hidden=!menu.hidden;});
  document.querySelectorAll('[data-subject]').forEach(b=>b.addEventListener('click',()=>{selectedSubject=b.dataset.subject;render()}));
  document.querySelectorAll('[data-focus-coach-start]').forEach(button=>button.addEventListener('click',()=>{const id=button.dataset.focusCoachStart;if(!store.data.subjects.some(subject=>subject.id===id))return;selectedSubject=id;showTimer();}));
  $('#startFocus')?.addEventListener('click',()=>{if(!selectedSubject&&store.data.subjects[0])selectedSubject=store.data.subjects[0].id;if(!selectedSubject){alert('Please add a subject first.');page='subjects';render();return}showTimer();});
  $('#addSubject')?.addEventListener('click',async()=>{const name=await askText('Add a subject','e.g. Statistics');if(name){try{store.addSubject(name);render();toast('Subject added','success')}catch(e){toast(e.message,'error')}}});
  document.querySelectorAll('[data-edit-subject]').forEach(b=>b.addEventListener('click',async()=>{const s=store.data.subjects.find(x=>x.id===b.dataset.editSubject);const name=await askText('Edit subject name','Subject name',s?.name||'');if(name){try{store.editSubject(s.id,name);render();toast('Subject updated','success')}catch(e){toast(e.message,'error')}}}));
  document.querySelectorAll('[data-delete-subject]').forEach(b=>b.addEventListener('click',async()=>{if(await askConfirm('Delete this subject? Past sessions will remain in history.')){store.deleteSubject(b.dataset.deleteSubject);if(selectedSubject===b.dataset.deleteSubject)selectedSubject=store.data.subjects[0]?.id||'';render()}}));
  $('#addPlan')?.addEventListener('click',async()=>{if(!store.data.subjects.length){toast('Add a subject first','error');return;}const value=await askPlanForm();if(value){try{store.addPlan(value.weekday,value.subjectId,value.minutes);plannerDay=value.weekday;render();toast('Study block added','success')}catch(e){toast(e.message,'error')}}});
  document.querySelectorAll('[data-planner-day]').forEach(b=>b.addEventListener('click',()=>{plannerDay=Number(b.dataset.plannerDay);render()}));
  document.querySelectorAll('[data-start-plan]').forEach(b=>b.addEventListener('click',()=>{const plan=store.data.plans.find(p=>p.id===b.dataset.startPlan);if(!plan)return;selectedSubject=plan.subjectId;showTimer()}));
  document.querySelectorAll('[data-edit-plan]').forEach(b=>b.addEventListener('click',async()=>{const p=store.data.plans.find(x=>x.id===b.dataset.editPlan);if(!p)return;const value=await askPlanForm(p);if(value){try{store.updatePlan(p.id,value);plannerDay=value.weekday;render();toast('Study block updated','success')}catch(e){toast(e.message,'error')}}}));
  document.querySelectorAll('[data-delete-plan]').forEach(b=>b.addEventListener('click',()=>{store.deletePlan(b.dataset.deletePlan);render();toast('Study block removed','success')}));
  $('#addTask')?.addEventListener('click',async()=>{const value=await askTaskForm();if(value){try{store.addTask(value.title,value.priority,value.dueDate);render();toast('Task added','success')}catch(e){toast(e.message,'error')}}});
  $('#dashboardChartType')?.addEventListener('change',e=>{try{store.setDashboardChartType(e.target.value);dashboardChartType=store.data.settings.dashboardChartType;render();toast('Chart preference saved','success')}catch(error){e.target.value=dashboardChartType;toast(error.message,'error')}});
  document.querySelectorAll('[data-add-subtask]').forEach(b=>b.addEventListener('click',async()=>{const title=await askText('Add sub-task','What is the next small step?');if(title){try{store.addSubtask(b.dataset.addSubtask,title);render();toast('Sub-task added','success')}catch(e){toast(e.message,'error')}}}));
  document.querySelectorAll('[data-subtask]').forEach(b=>b.addEventListener('change',()=>{store.toggleSubtask(b.dataset.subtaskTask,b.dataset.subtask,b.checked);render()}));
  document.querySelectorAll('[data-delete-subtask]').forEach(b=>b.addEventListener('click',()=>{store.deleteSubtask(b.dataset.deleteSubtaskTask,b.dataset.deleteSubtask);render();toast('Sub-task removed','success')}));
  const applyTaskSearch=()=>{const input=$('#taskSearch');if(!input)return;taskSearch=input.value;const q=taskSearch.trim().toLocaleLowerCase();let shown=0;document.querySelectorAll('.task-card').forEach(card=>{const match=!q||(card.dataset.search||'').includes(q);card.hidden=!match;if(match)shown++;});let empty=$('#taskSearchEmpty');if(!empty){empty=document.createElement('p');empty.id='taskSearchEmpty';empty.className='muted';empty.textContent='No tasks match this search.';$('.task-list')?.append(empty);}empty.hidden=!q||shown>0;};
  $('#taskSearch')?.addEventListener('input',applyTaskSearch);applyTaskSearch();
  $('#taskFilter')?.addEventListener('change',e=>{taskFilter=e.target.value;render()});
  document.querySelectorAll('[data-task]').forEach(b=>b.addEventListener('change',()=>{const x=store.data.tasks.find(t=>t.id===b.dataset.task);if(x){store.toggleTask(x.id,b.checked);render()}}));
  document.querySelectorAll('[data-edit-task]').forEach(b=>b.addEventListener('click',async()=>{const task=store.data.tasks.find(t=>t.id===b.dataset.editTask);if(!task)return;const value=await askTaskForm(task);if(value){try{store.updateTask(task.id,value);render();toast('Task updated','success')}catch(e){toast(e.message,'error')}}}));
  document.querySelectorAll('[data-delete-task]').forEach(b=>b.addEventListener('click',()=>{store.deleteTask(b.dataset.deleteTask);render()}));
  $('#addNote')?.addEventListener('click',async()=>{const title=await askText('New note title','Give your note a title');if(!title)return;const body=await askText('Write your note','Write a short note','',20000,true);if(body===null)return;store.addNote(title,body);render();toast('Note saved','success')});
  document.querySelectorAll('[data-edit-note]').forEach(b=>b.addEventListener('click',async()=>{const n=store.data.notes.find(x=>x.id===b.dataset.editNote);if(!n)return;const title=await askText('Edit note title','Note title',n.title);if(title===null)return;const body=await askText('Edit note content','Note content',n.body,20000,true);if(body===null)return;try{store.editNote(n.id,title,body);render();toast('Note updated','success')}catch(e){toast(e.message,'error')}}));
  document.querySelectorAll('[data-delete-note]').forEach(b=>b.addEventListener('click',async()=>{if(await askConfirm('Delete this note?')){store.deleteNote(b.dataset.deleteNote);render()}}));
  document.querySelectorAll('[data-delete-session]').forEach(b=>b.addEventListener('click',async()=>{if(await askConfirm('Delete this study record?')){store.deleteSession(b.dataset.deleteSession);render()}}));
  $('#dailyGoalSelect')?.addEventListener('change',e=>{try{store.setDailyGoal(e.target.value);render();toast('Daily target updated','success')}catch(err){toast(err.message,'error')}});
  $('#exportData')?.addEventListener('click',exportBackup);
  $('#importData')?.addEventListener('change',importBackup);
  $('#refreshStorageHealth')?.addEventListener('click',refreshStorageHealth);
  $('#requestPersistentStorage')?.addEventListener('click',async()=>{const granted=await requestPersistentStorage();toast(granted?'Persistent storage protection enabled.':'Persistent storage protection was not granted or is unsupported.','info');refreshStorageHealth()});
  if(page==='settings'){refreshStorageHealth();bindBlackHoleSettings(()=>toast('Black Hole preferences saved','success'));}
  $('#toggleTheme')?.addEventListener('click',()=>{store.data.settings.light=!store.data.settings.light;try{store.save();document.body.classList.toggle('light',store.data.settings.light);toast('Appearance preference saved','success')}catch(error){document.body.classList.toggle('light',store.data.settings.light);toast(error.message||'Appearance could not be saved','error')}});
}
async function exitTimerView(){
  if(!timer.active||!timerScreenActive)return;
  const leave=await askConfirm('Timer থেকে বের হবে? Timer বন্ধ হবে না—পেছনে চলতে থাকবে এবং পরে আবার Resume করতে পারবে।');
  if(!leave)return;
  timerScreenActive=false;
  stopTimerRenderLoop();
  if(history.state?.focusFlowTimer)history.back();
  page='overview';render();
  toast('Timer চলছে। Overview থেকে আবার Focus Screen খুলতে পারবে।','success');
}
async function finishFocusSession(){
  if(!timer.active)return;
  const confirmed=await askConfirm('এই Focus Session Finish করে Study History-তে Save করবে?');
  if(!confirmed)return;
  try{
    const duration=timer.finish();
    timerScreenActive=false;
    stopTimerRenderLoop();
    if(history.state?.focusFlowTimer)history.back();
    page='history';render();
    toast(duration?('Session saved · '+fmt(duration)):'Session finished','success');
  }catch(error){toast(error.message||'Session save করা যায়নি।','error');}
}
function showTimer(){
  if(!timer.active){
    try{timer.start(selectedSubject);}catch(error){toast(error.message||'Timer শুরু করা যায়নি।','error');return;}
  }
  timerScreenActive=true;
  stopTimerRenderLoop();
  syncNativeFocusTimer(timer,store.subjectName(timer.subjectId));
  if(!history.state?.focusFlowTimer)history.pushState({focusFlowTimer:true},'','#focus');
  const atomicScene='<div class="atomic-scene '+(timer.paused?'is-paused':'')+'" id="atomicScene"><div class="atom-aura"></div><div class="atom-orbit orbit-one"><i class="electron electron-one"></i></div><div class="atom-orbit orbit-two"><i class="electron electron-two"></i></div><div class="atom-orbit orbit-three"><i class="electron electron-three"></i></div><div class="atom-nucleus"><i></i><i></i><i></i><i></i></div><div class="atom-energy-rings"><i></i><i></i><i></i></div><button class="focus-core" id="timerToggle" aria-label="Pause or resume focus timer"><strong id="clock" aria-live="off">00:00:00</strong></button></div>';
  const blackholeScene='<div class="blackhole-scene '+(timer.paused?'is-paused':'')+'" id="blackholeScene"><div class="bh-starfield" aria-hidden="true"></div><div class="bh-lensing" aria-hidden="true"></div><div class="bh-lensing-arc bh-lensing-arc-a" aria-hidden="true"></div><div class="bh-lensing-arc bh-lensing-arc-b" aria-hidden="true"></div><div class="bh-light-beams" aria-hidden="true"><i></i><i></i><i></i></div><div class="bh-energy-waves" aria-hidden="true"><i></i><i></i><i></i></div><div class="bh-disk bh-disk-outer" aria-hidden="true"></div><div class="bh-disk bh-disk-inner" aria-hidden="true"></div><div class="bh-corona" aria-hidden="true"></div><button class="focus-core" id="timerToggle" aria-label="Pause or resume focus timer"><strong id="clock" aria-live="off">00:00:00</strong></button><span class="bh-particle bh-particle-a" aria-hidden="true"></span><span class="bh-particle bh-particle-b" aria-hidden="true"></span><span class="bh-particle bh-particle-c" aria-hidden="true"></span></div>';
  const blueHeartScene='<div class="blue-heart-scene" id="blueHeartScene"><canvas id="blueHeartCanvas" aria-label="Blue particle heart animation"></canvas><button class="blue-heart-clock" id="timerToggle" aria-label="Pause or resume focus timer"><strong id="clock" aria-live="off">00:00:00</strong></button></div>';
  const heartParticleScene='<div class="heart-particle-scene" id="heartParticleScene"><canvas id="heartParticleCanvas" aria-label="Heart particle animation"></canvas><button class="heart-particle-clock" id="timerToggle" aria-label="Pause or resume focus timer"><strong id="clock" aria-live="off">00:00:00</strong></button></div>';
  const cosmicScene=timerTheme==='spiral'
    ? '<div class="cosmic-model-scene spiral-galaxy-scene" id="cosmicScene"><div class="cosmic-starfield" aria-hidden="true"></div><svg class="galaxy-art" viewBox="0 0 600 600" aria-hidden="true"><defs><linearGradient id="galaxyArm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0bd"/><stop offset=".28" stop-color="#ff9dcb"/><stop offset=".62" stop-color="#9a8cff"/><stop offset="1" stop-color="#65dff5" stop-opacity=".04"/></linearGradient><filter id="galaxyGlow"><feGaussianBlur stdDeviation="5"/></filter></defs><g class="galaxy-arms"><path d="M300 300 C326 272 365 255 402 271 C448 291 465 341 444 383 C419 431 359 449 306 425 C240 396 214 327 242 265 C274 193 363 162 441 196"/><path d="M300 300 C326 272 365 255 402 271 C448 291 465 341 444 383 C419 431 359 449 306 425 C240 396 214 327 242 265 C274 193 363 162 441 196" transform="rotate(90 300 300)"/><path d="M300 300 C326 272 365 255 402 271 C448 291 465 341 444 383 C419 431 359 449 306 425 C240 396 214 327 242 265 C274 193 363 162 441 196" transform="rotate(180 300 300)"/><path d="M300 300 C326 272 365 255 402 271 C448 291 465 341 444 383 C419 431 359 449 306 425 C240 396 214 327 242 265 C274 193 363 162 441 196" transform="rotate(270 300 300)"/></g><g class="galaxy-dust"><circle cx="402" cy="271" r="3"/><circle cx="444" cy="383" r="2.5"/><circle cx="242" cy="265" r="2"/><circle cx="198" cy="346" r="2.5"/><circle cx="365" cy="158" r="2"/></g></svg><div class="galaxy-core-glow" aria-hidden="true"></div><button class="focus-core cosmic-focus-core" id="timerToggle" aria-label="Pause or resume focus timer"><strong id="clock" aria-live="off">00:00:00</strong></button></div>'
    : '<div class="cosmic-model-scene binary-star-scene" id="cosmicScene"><div class="binary-starfield" aria-hidden="true"></div><div class="binary-orbit binary-orbit-wide" aria-hidden="true"><i class="binary-star star-blue"></i><i class="binary-star star-gold"></i></div><div class="binary-orbit binary-orbit-inner" aria-hidden="true"><i class="binary-star star-white"></i><i class="binary-star star-violet"></i></div><div class="binary-gravity-rings" aria-hidden="true"></div><button class="focus-core cosmic-focus-core" id="timerToggle" aria-label="Pause or resume focus timer"><strong id="clock" aria-live="off">00:00:00</strong></button></div>';
  const sceneMarkup=timerTheme==='atomic'?atomicScene:timerTheme==='blackhole'?blackholeScene:timerTheme==='blueheart'?blueHeartScene:timerTheme==='heartparticle'?heartParticleScene:cosmicScene;
  const focusModeClass=timerTheme==='atomic'?'atomic-focus-screen':(['spiral','binary'].includes(timerTheme)?'cosmic-focus-screen':timerTheme==='blueheart'?'blue-heart-focus-screen':timerTheme==='heartparticle'?'heart-particle-focus-screen':'');
  const backgroundMarkup=['blueheart','heartparticle'].includes(timerTheme)?'':'<div class="space-particles" aria-hidden="true"></div><div class="focus-nebula" aria-hidden="true"></div><div class="focus-orbit orbit-a" aria-hidden="true"></div><div class="focus-orbit orbit-b" aria-hidden="true"></div>';
  $('#app').innerHTML='<div class="focus-screen '+focusModeClass+'"><button type="button" class="exit-focus" id="exitFocus" aria-label="Exit focus screen" title="Exit focus screen">×</button>'+backgroundMarkup+sceneMarkup+'<div class="focus-session-controls"><button class="finish-session-btn" id="finishFocus" aria-label="Finish focus session">Finish Session</button></div></div>';
  updateBlackHoleFocus=mountBlackHoleFocus($('#blackholeScene'))||(()=>{});
  if(timerTheme==='blueheart')unmountBlueParticleHeart=mountBlueParticleHeart($('#blueHeartScene'));
  if(timerTheme==='heartparticle')unmountHeartParticleTheme=mountHeartParticleTheme($('#heartParticleScene'));
  paintTimer();
  timerRenderInterval=setInterval(()=>{if(!$('#clock')){stopTimerRenderLoop();return}paintTimer();},1000);
  $('#timerToggle').addEventListener('click',()=>{try{timer.toggle();}catch(error){toast(error.message,'error');}});
  $('#exitFocus').addEventListener('click',exitTimerView);
  $('#finishFocus').addEventListener('click',finishFocusSession);
}
async function exportBackup(){try{const {blob,filename,count,checksum}=await buildVerifiedBackupBlob(store.data);const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);try{localStorage.setItem('focus-flow-last-backup-prepared',JSON.stringify({at:new Date().toISOString(),checksum,count}))}catch{}toast('Backup verified and download prepared. Check Downloads.','success')}catch(error){toast('Backup তৈরি করা যায়নি: '+error.message,'error')}}
async function importBackup(e){const file=e.target.files?.[0];if(!file)return;try{const preview=await inspectBackupFile(file);const c=preview.count;const details='Backup preview\n'+(preview.legacy?'Legacy version-4 JSON':'Integrity verified')+'\n'+(preview.createdAt?'Created: '+preview.createdAt:'')+'\n\nSubjects: '+c.subjects+'\nSessions: '+c.sessions+'\nTasks: '+c.tasks+'\nPlans: '+c.plans+'\nNotes: '+c.notes+'\n\nবর্তমান study data replace হবে। আগে current data-এর backup রেখেছ?';if(!await askConfirm(details))return;store.import(preview.data);render();toast('Backup restored and validated successfully','success')}catch(error){toast('Restore হয়নি: '+(error.message||'Invalid backup file'),'error')}finally{e.target.value=''}}
async function refreshStorageHealth(){const root=$('#storageHealthDetails');if(!root)return;root.textContent='Checking…';try{const h=await getStorageHealth();const used=h.estimate?.usage,total=h.estimate?.quota;const fmt=n=>n<1024*1024?(n/1024).toFixed(0)+' KB':(n/1024/1024).toFixed(1)+' MB';root.innerHTML='<div><span>Local app data</span><b class="'+(h.localStorage?'health-good':'health-bad')+'">'+(h.localStorage?'Available':'Unavailable')+'</b></div><div><span>Browser database</span><b class="'+(h.indexedDB?'health-good':'health-bad')+'">'+(h.indexedDB?'Available':'Unavailable')+'</b></div><div><span>Estimated browser storage</span><b>'+(Number.isFinite(used)&&Number.isFinite(total)?fmt(used)+' / '+fmt(total):'Not reported')+'</b></div><div><span>Persistent storage protection</span><b>'+(h.persisted===true?'Granted':h.persisted===false?'Not granted':'Unknown')+'</b></div>'}catch{root.textContent='Storage health could not be checked on this device.'}}
window.addEventListener('popstate',async()=>{if(!timerScreenActive||!timer.active)return;const leave=await askConfirm('Focus Screen থেকে বের হবে? Timer ব্যাকগ্রাউন্ডে চলতে থাকবে; Finish হবে না।');if(leave){timerScreenActive=false;stopTimerRenderLoop();page='overview';render();toast('Timer continues in background','success');}else{history.pushState({focusFlowTimer:true},'','#focus');}});
window.addEventListener('pagehide',()=>{if(timer.active){try{timer.persist();}catch(error){console.error('Could not persist timer during page hide',error);}}});
document.addEventListener('visibilitychange',()=>{if(timer.active){if(document.visibilityState==='hidden'){try{timer.persist();}catch(error){toast('Timer backup failed: '+error.message,'error');}}else{syncNativeFocusTimer(timer,store.subjectName(timer.subjectId));}}});
store.data.settings.light&&(document.body.classList.add('light'));
if(timer.active){selectedSubject=timer.subjectId||selectedSubject;showTimer();}else{render();}
if(store.recoveryAvailable) toast('A damaged local-data snapshot was preserved for recovery. Check device storage before continuing.','error');
if('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
