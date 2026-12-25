// Pure helpers lifted out of ScotSwim.dc.html: formatting, date maths,
// chart ticks, and the error-message tables. Nothing here reads component
// state, the DOM, or Firestore — every one takes arguments and returns a
// value, which is exactly why they could leave the component at all.
//
// The component keeps methods of the same names that delegate here, so
// call sites everywhere else are unchanged.
(function (root) {
  const ScotSwimCore = {
  fmt(t){if(t>=60){const m=Math.floor(t/60);const s=t-m*60;return m+':'+s.toFixed(2).padStart(5,'0')}return t.toFixed(2)},
  ptsOf(s){
    // Real SwimCloud season points (2025-26)
    const R={'Andrew Barrett':494.15,'Cody Benkovsky':496.25,'Rayane Debbarh':273.45,
      'Ryan Fowler':452.55,'Brett Gaff':381.10,'Anthony Kulka':415.95,'Colin Moran':552.20,
      'Noah Newman':452.20,'Max Nielsen':469.00,'Colton Ralko':433.85,'Morrison Wood':474.20,
      'Zoe Barringer':460.00,'Anya Drewnicki':371.35,'Sofia Floros':493.85,'Marie Halligan':320.85,
      'Aubrey Hawks':373.60,'Emma Hoy':466.60,'Katelyn Lamphere':378.90,'Grace Ludema':558.20,'Isabel Lyshol':213.00,
      'Maddie McGuire':180.65,'Sarah Rabbideau':478.25,'Heidi Ragainis':394.75,'Sierra Scott':483.45,
      'Abi Spitzley':448.85,'Hannah Sullivan':492.85,'Valerie Vinci':441.15,'Delilah Zingelewicz':506.00};
    return R[s.id]??null;
  },
  teamProgressionOf(gender){
    const seasons=['2016-2017','2017-2018','2018-2019','2019-2020','2020-2021','2021-2022','2022-2023','2023-2024','2024-2025','2025-2026'];
    const shorts=['16-17','17-18','18-19','19-20','20-21','21-22','22-23','23-24','24-25','25-26'];
    const men=[332,430,478,464,496,488,524,520,502,532];
    const women=[471,467,525,502,493,505,520,528,506,500];
    const pts=gender==='W'?women:men;
    return seasons.map((season,i)=>({season,short:shorts[i],pts:pts[i]}));
  },
  // Is this scheduled session a lift? The LIFT tag is the intended
  // marker, but coaches routinely put lifts on the schedule under
  // another tag — "Team Lift in Sherm" tagged DRY, say — and then the
  // athletes get no Mark done button and their lift count stays at 0.
  // So the session's name counts as well: any standalone "lift" word
  // ("Lift — team", "Team lift in Sherman", "Lifting", "Lifts") makes it
  // a lift regardless of tag. \b before the l keeps "uplifting" out, and
  // the optional suffixes stop short of "deadlift"/"lift-off" since the
  // \b at the front already requires lift to start the word.
  isLiftSession(s){
    if(!s)return false;
    if(String(s.tag||'').trim().toUpperCase()==='LIFT')return true;
    return /\blift(s|ed|ing)?\b/i.test(String(s.n||''));
  },
  // What kind of attendance a session gets, or null for a rest day.
  sessionKind(s){
    if(!s)return null;
    if(this.isLiftSession(s))return 'lift';
    return {POOL:'swim',DIVE:'dive',DRY:'dry'}[s.tag]||null;
  },
  // Gives every session on a day a lasting id (aid), so its attendance
  // stays with it when a coach edits the time or removes the one before.
  // Sessions saved before ids existed are numbered in order. The first pool
  // or diving one is always swim-1: that is where attendance was kept when
  // there was one record a day (see attKey in the app).
  withSessionIds(sessions){
    const list=(sessions||[]).filter(Boolean),used=new Set(list.map(s=>s.aid).filter(Boolean));
    return list.map(s=>{
      if(s.aid)return s;
      const kind=this.sessionKind(s)||'rest',base=kind==='dive'?'swim':kind;
      let n=1;while(used.has(base+'-'+n))n++;
      used.add(base+'-'+n);
      return {...s,aid:base+'-'+n};
    });
  },
  // The sessions of one day that attendance is taken at. solo is a lift the
  // athletes do in their own time and tick off themselves. When pool and
  // diving run on the same day, diving is for the divers only, and a diver
  // left unmarked at the pool hasn't missed anything.
  attSessions(sessions){
    const list=this.withSessionIds(sessions).map(s=>({id:s.aid,kind:this.sessionKind(s),name:s.n||'',when:s.t||'',
      start:this.sessionStart(s.t)})).filter(s=>s.kind);
    const both=list.some(s=>s.kind==='swim')&&list.some(s=>s.kind==='dive');
    return list.map(s=>({...s,
solo:s.kind==='lift'&&(/\bon (your|their) own\b/i.test(s.name)||/any\s*time/i.test(s.when)),
      time:s.start===null?(/any\s*time/i.test(s.when)?'Anytime':s.when.trim()):this.clockLabel(s.start),
      diversOnly:both&&s.kind==='dive',diversOptional:both&&s.kind==='swim'}));
  },
  clockLabel(m){return (Math.floor(m/60)%12||12)+':'+String(m%60).padStart(2,'0')+(m<720?' AM':' PM');},
  // What a coach changed when they tapped Done on a meet lineup, so the
  // notification can say it ("added 2 pics", "updated the note") instead
  // of a generic "updated the lineup". A lineup is {pics:[img], pdf:
  // {name,pages:[img]}|null, notes}. before is null for a first post.
  // Pics are compared by content, so a reorder shows up as a change to
  // the pics without being mistaken for adding or removing any.
  lineupChange(before,after){
    const first=!before;
    const b=before||{pics:[],pdf:null,notes:''},a=after||{pics:[],pdf:null,notes:''};
    const bp=b.pics||[],ap=a.pics||[];
    const picsAdded=ap.filter(x=>!bp.includes(x)).length;
    const picsRemoved=bp.filter(x=>!ap.includes(x)).length;
    const reordered=!picsAdded&&!picsRemoved&&bp.some((x,i)=>x!==ap[i]);
    const pics=picsAdded&&!picsRemoved?'added':picsRemoved&&!picsAdded?'removed'
      :(picsAdded||picsRemoved||reordered)?'updated':null;
    const hasPdf=p=>!!(p&&p.pages&&p.pages.length);
    const pb=hasPdf(b.pdf)?b.pdf:null,pa=hasPdf(a.pdf)?a.pdf:null;
    const pdf=!pb&&pa?'added':pb&&!pa?'removed'
      :pb&&pa&&(pb.name!==pa.name||pb.pages.length!==pa.pages.length||pb.pages.some((x,i)=>x!==pa.pages[i]))?'replaced':null;
    const nb=(b.notes||'').trim(),na=(a.notes||'').trim();
    const note=!nb&&na?'added':nb&&!na?'removed':nb!==na?'updated':null;
    const empty=!ap.length&&!pa&&!na;
    return {first,pics,picsAdded,picsRemoved,pdf,note,empty,changed:first||!!(pics||pdf||note)};
  },
  lineupChangeMessage(ch,who,meet){
    if(!ch||!ch.changed)return null;
    const L=' the lineup for '+meet;
    if(ch.first)return who+' posted'+L;
    const n=x=>x===1?'a pic':x+' pics';
    const join=l=>l.length===2?l.join(' and '):l.slice(0,-1).join(', ')+' and '+l[l.length-1];
    const kinds=['pics','pdf','note'].filter(k=>ch[k]);
    if(kinds.length>1){
      // When every change is the same kind, say which: "removed the PDF
      // and the note" is more use to an athlete than "updated" them.
      const verbs=new Set(kinds.map(k=>ch[k]));
      if(verbs.size===1&&verbs.has('removed'))
        return who+' removed '+join(kinds.map(k=>k==='pics'?n(ch.picsRemoved):k==='pdf'?'the PDF':'the note'))+' from'+L;
      if(verbs.size===1&&verbs.has('added'))
        return who+' added '+join(kinds.map(k=>k==='pics'?n(ch.picsAdded):k==='pdf'?'a PDF':'a note'))+' to'+L;
      return who+' updated '+join(kinds.map(k=>k==='pics'?'the pics':k==='pdf'?'the PDF':'the note'))+' on'+L;
    }
    const say={
      pics:{added:'added '+n(ch.picsAdded)+' to',removed:'removed '+n(ch.picsRemoved)+' from',updated:'updated the pics on'},
      pdf:{added:'added a PDF to',replaced:'replaced the PDF on',removed:'removed the PDF from'},
      note:{added:'added a note to',updated:'updated the note on',removed:'removed the note from'},
    };
    for(const k of ['pics','pdf','note'])if(ch[k])return who+' '+say[k][ch[k]]+L;
    return null;
  },
  // Full posted-at stamp for an announcement — day of week, exact date and
  // time, not just "Sep 23". A coach may post more than one thing in a
  // day, and athletes reading it later want to know how recent it is.
  fmtAnnDate(ms){
    const d=new Date(ms);
    const day=d.toLocaleDateString('en-US',{weekday:'short'});
    const date=d.toLocaleDateString('en-US',{month:'short',day:'numeric'});
    const time=d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
    return day+', '+date+' · '+time;
  },
  // The coach's target time/height for an event, from the athlete's
  // current personal best plus whatever adjustment ("delta") the coach
  // dialed in — the same formula the goal-progress bar uses (mkGoals +
  // goalOf in the app), factored out here so a before/after comparison
  // (did this edit just cross the goal?) can call it with an explicit pb
  // rather than the live, already-mutated roster object.
  goalTarget(pb,delta,isDive){
    const baseline=isDive?Math.round(pb*1.05*10)/10:Math.round(pb*(pb<60?0.988:0.991)*100)/100;
    return Math.round(baseline*2)/2+(delta||0);
  },
  // Whether a personal best of `pb` meets a `target` — lower is better for
  // swimming, higher for diving.
  goalReached(pb,target,isDive){
    return isDive?pb>=target:pb<=target;
  },
  // Whether `newBest` is a genuine improvement on `prevBest` — null/undefined
  // on either side means there was nothing to compare (a brand new event
  // with no prior record isn't "beating" anything).
  isNewPB(prevBest,newBest,isDive){
    if(prevBest==null||newBest==null)return false;
    return isDive?newBest>prevBest:newBest<prevBest;
  },
  meetDateParts(startISO,endISO){
    const MON=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
    const WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    const cap=s=>s[0]+s.slice(1).toLowerCase();
    const parse=iso=>{const [y,mo,d]=iso.split('-').map(Number);return new Date(y,mo-1,d)};
    const s=parse(startISO);
    const d1=MON[s.getMonth()];
    if(!endISO||endISO===startISO){
      return {d1,d2:String(s.getDate()),d:WD[s.getDay()]+', '+cap(d1)+' '+s.getDate()+', '+s.getFullYear()};
    }
    const e=parse(endISO);
    const sameMonth=s.getMonth()===e.getMonth()&&s.getFullYear()===e.getFullYear();
    if(sameMonth){
      return {d1,d2:s.getDate()+'–'+e.getDate(),d:cap(d1)+' '+s.getDate()+'–'+e.getDate()+', '+s.getFullYear()};
    }
    const eMon=MON[e.getMonth()];
    return {d1,d2:String(s.getDate()),d:cap(d1)+' '+s.getDate()+' – '+cap(eMon)+' '+e.getDate()+', '+e.getFullYear()};
  },
  fmtDuration(totalMin){
    const m=Math.round(totalMin);
    if(m<=0)return '0m';
    const h=Math.floor(m/60),rem=m%60;
    return h>0?(h+'h '+rem+'m'):(rem+'m');
  },
  niceTicks(min,max,targetCount,forceStep){
    const range=(max-min)||1;
    let niceStep;
    if(forceStep){
      niceStep=forceStep;
    }else{
      const rawStep=range/targetCount;
      const magnitude=Math.pow(10,Math.floor(Math.log10(rawStep)));
      const norm=rawStep/magnitude;
      niceStep=(norm<=1?1:norm<=2?2:norm<=2.5?2.5:norm<=5?5:10)*magnitude;
    }
    const niceMin=Math.floor(min/niceStep)*niceStep;
    const niceMax=Math.ceil(max/niceStep)*niceStep;
    const ticks=[];
    for(let v=niceMin;v<=niceMax+niceStep*0.001;v+=niceStep)ticks.push(Math.round(v*1000)/1000);
    return ticks;
  },
  ymd(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')},
  attStateOf(v){
    if(v==='excused')return 'excused';
    if(v===false||v==='unexcused')return 'unexcused';
    return 'present';
  },
  parseEntryDate(raw){
    const s=(raw||'').trim();if(!s)return null;
    let m;
    if((m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/))){
      let yr=m[3];yr=yr.length===2?'20'+yr:yr;
      const d=new Date(+yr,+m[1]-1,+m[2]);
      return isNaN(d.getTime())?null:d;
    }
    if((m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))){
      const d=new Date(+m[1],+m[2]-1,+m[3]);
      return isNaN(d.getTime())?null:d;
    }
    // Falls back to the browser's own date parser for anything typed (or
    // auto-filled) in a recognizable but non-slash form — a phone
    // keyboard's date-suggestion chip inserts text like "Oct 25, 2025"
    // instead of the mm/dd/yyyy the placeholder asks for, and the strict
    // patterns above don't match that, which was silently leaving the
    // progression chart's x-axis blank for anyone who typed a date that
    // way instead of with slashes.
    const fallback=new Date(s);
    return isNaN(fallback.getTime())?null:fallback;
  },
  fmtEntryDate(d){
    return String(d.getMonth()+1).padStart(2,'0')+'/'+String(d.getDate()).padStart(2,'0')+'/'+d.getFullYear();
  },
  fmtEntryDateParts(d){
    const MO=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return [MO[d.getMonth()]+' '+d.getDate()+',',String(d.getFullYear())];
  },
  seasonStartYear(dateObj){
    const mo=dateObj.getMonth();
    return mo>=7?dateObj.getFullYear():dateObj.getFullYear()-1;
  },
  fmtImp(s,imp){
    const pct=(s.diver?imp.frac:-imp.frac)*100;
    return (pct>=0?'+':'−')+Math.abs(pct).toFixed(1)+'%';
  },
  isTransient(code){
    return ['unavailable','deadline-exceeded','internal','resource-exhausted','aborted','cancelled',
      'auth/network-request-failed','auth/internal-error','auth/timeout'].indexOf(code)>=0;
  },
  agoLabel(ts){
    const mins=Math.floor((Date.now()-ts)/60000);
    if(mins<1)return 'just now';
    if(mins<60)return mins+'m ago';
    const hrs=Math.floor(mins/60);
    if(hrs<24)return hrs+'h ago';
    const days=Math.floor(hrs/24);
    if(days===1)return 'yesterday';
    if(days<7)return days+'d ago';
    return new Date(ts).toLocaleDateString(undefined,{month:'short',day:'numeric'});
  },
  // "100 Free Women", "200 Individual Medley", "1 M Diving Men" -> the
  // app's event id. Null for relays and anything the app doesn't track.
  meetEventId(name){
    const s=String(name||'').toLowerCase();
    if(/relay/.test(s))return null;
    if(/div/.test(s)){
      const d=s.match(/\b(1|3|one|three)[\s-]*m(eter)?\b/);
      return d?(d[1]==='1'||d[1]==='one'?'DV1':'DV3'):null;
    }
    if(/\b(1|one) mile\b/.test(s))return '1650FR';
    const m=s.match(/\b(\d+)\s*(?:y|yds?|yards?)?\s*(free|back|breast|butterfly|fly|im\b|individual medley)/);
    if(!m)return null;
    const id=m[1]+{free:'FR',back:'BK',breast:'BR',butterfly:'FL',fly:'FL',im:'IM','individual medley':'IM'}[m[2]];
    return ['50FR','100FR','200FR','500FR','1000FR','1650FR','50BK','100BK','200BK',
      '50BR','100BR','200BR','50FL','100FL','200FL','200IM','400IM'].includes(id)?id:null;
  },
  // A results PDF says "Val Vinci" where the roster says "Valerie Vinci".
  // The last name must match exactly and one first name must begin the
  // other. Two athletes fitting equally well is no match: a missing time
  // is easy to spot and add, a time on the wrong person is not.
  matchAthlete(name,athletes){
    // Neither first name begins the other here, so spell the pair out.
    const words=n=>String(n||'').toLowerCase().trim().replace(/^abigail\b/,'abby').split(/\s+/);
    const w=words(name),full=w.join(' ');
    const exact=athletes.find(a=>words(a.name).join(' ')===full);
    if(exact)return exact;
    if(w.length<2)return null;
    const hits=athletes.filter(a=>{
      const o=words(a.name);
      return o.slice(1).join(' ')===w.slice(1).join(' ')
        &&(o[0].startsWith(w[0])||w[0].startsWith(o[0]));
    });
    return hits.length===1?hits[0]:null;
  },
  // Reads a meet results PDF. `pages` is one list of {str,x,y} per page, y
  // measured up from the bottom as pdf.js gives it. Pages must stay apart:
  // every page reuses the same y values, so pooling them interleaves
  // unrelated rows.
  //
  // Only the layout with a Name / Team / Time (or Pts) header row above
  // each event is understood. The header's own positions say which column
  // is which, which is what tells a final time from the splits beside it.
  // Any other layout yields nothing rather than a guess.
  parseMeetResults(pages,athletes,team){
    const TIME=/^(\d{1,2}:\d{2}\.\d{2}|\d{1,3}\.\d{2})$/;
    const results=[],unmatched=[];
    const ours=String(team||'').toLowerCase();
    let eventId=null,cols=null;
    (pages||[]).forEach(items=>{
      const rows=[];
      (items||[]).map(i=>({str:String(i.str||'').trim(),x:i.x,y:i.y})).filter(i=>i.str)
        .sort((a,b)=>b.y-a.y).forEach(i=>{
          const last=rows[rows.length-1];
          if(last&&last.y-i.y<=3)last.items.push(i);
          else rows.push({y:i.y,items:[i]});
        });
      rows.forEach(({items:row})=>{
        row.sort((a,b)=>a.x-b.x);
        const ev=row.map(i=>i.str).join(' ').match(/^Event\s*#?\s*\d+\s*[-–:]?\s*(.+)$/i);
        if(ev){eventId=this.meetEventId(ev[1]);cols=null;return;}
        if(!eventId)return;
        const head=re=>{const h=row.find(i=>re.test(i.str));return h?h.x:null;};
        const nameX=head(/^name$/i),teamX=head(/^team$/i),timeX=head(/^(time|pts|points)$/i);
        if(nameX!=null&&teamX!=null&&timeX!=null){
          const scoreX=head(/^score$/i);
          cols={nameX,teamX,scoreX:scoreX==null?Infinity:scoreX};
          return;
        }
        if(!cols)return;
        const teamCell=row.find(i=>Math.abs(i.x-cols.teamX)<=5);
        if(!teamCell||teamCell.str.toLowerCase()!==ours)return;
        // Left of the name sits the place: "3", "= 3" for a tie, "X" for an
        // exhibition swim, which is a real time that just doesn't score.
        const name=row.filter(i=>i.x>=cols.nameX&&i.x<teamCell.x&&!/^(=?\s*\d*|X)$/.test(i.str)).map(i=>i.str).join(' ');
        const cells=row.filter(i=>i.x>teamCell.x&&i.x<cols.scoreX);
        const final=cells[cells.length-1];
        // DQ, scratch and no-show land here too: a real row, but no time.
        if(!name||!final||!TIME.test(final.str))return;
        const a=this.matchAthlete(name,athletes||[]);
        if(a)results.push({athleteId:a.id,athleteName:a.name,eventId,time:final.str});
        else if(!unmatched.includes(name))unmatched.push(name);
      });
    });
    return {results,unmatched};
  },
  // Saving a results file replaces the meet's document. Relay splits aren't
  // read from the PDF, so any already saved for the meet are carried over.
  keepRelays(next,existing){
    return next.some(r=>r.relay)?next:[...next,...(existing||[]).filter(r=>r.relay)];
  },
  // A swimmer's season swims, folded into groups with the newest first.
  // key(swim) names the group a swim belongs to. Within a group swims are
  // newest first too, and keep their given order on the same day.
  groupSwims(swims,key){
    const groups=new Map();
    swims.forEach((x,i)=>{
      const k=key(x);
      if(!groups.has(k))groups.set(k,[]);
      groups.get(k).push({x,i});
    });
    return [...groups].map(([k,list])=>({key:k,
      swims:list.sort((a,b)=>b.x.date-a.x.date||a.i-b.i).map(({x})=>x)}))
      .sort((a,b)=>b.swims[0].date-a.swims[0].date);
  },
  // The minute of the day a session starts, from what the coach typed:
  // "6:00 – 7:30 AM" is 6:00 AM, "11:00 – 1:00 PM" is 11:00 AM. Null when
  // there is no clock time, as in "Anytime".
  sessionStart(text){
    const m = String(text || '').match(/(\d{1,2})(?::(\d{2}))?\s*(?:([ap])\.?m\.?)?\s*(?:(?:-|–|—|to)\s*(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m|$|\s)/i);
    if (!m || !(m[3] || m[6])) return null;
    const minutes = (h, min, half) => (h % 12 + (half.toLowerCase() === 'p' ? 12 : 0)) * 60 + Number(min || 0);
    if (m[3]) return minutes(+m[1], m[2], m[3]);
    // One AM or PM after a range belongs to its end. The start shares it,
    // unless that would put the start after the end.
    const start = minutes(+m[1], m[2], m[6]);
    return start < minutes(+m[4], m[5], m[6]) ? start : (start + 720) % 1440;
  },
  // Start times of the day's practices, given which tag counts as one.
  practiceStarts(sessions,tag){
    return (sessions||[]).filter(s=>s&&s.tag===tag).map(s=>this.sessionStart(s.t)).filter(m=>m!=null);
  },
  // Personal bests from SwimCloud, {athlete: {event: time}}, are kept beside
  // the meets, in meetResults under this name.
  BESTS_DOC:'personal-bests',
  // Loading a season file over a meet that may already have results. The
  // file wins for every event it has for an athlete, which is how a wrong
  // time or date gets fixed. Anything it doesn't mention is kept: relay
  // splits, and athletes or events someone added by hand.
  mergeMeetResults(next,existing){
    const swim=r=>r.athleteId+'|'+r.eventId+'|'+r.time,event=r=>r.athleteId+'|'+r.eventId;
    const swims=new Set(next.map(swim)),events=new Set(next.filter(r=>!r.relay).map(event));
    return [...next,...(existing||[]).filter(r=>!swims.has(swim(r))&&(r.relay||!events.has(event(r))))];
  },
  // An athlete who logged a meet swim themselves would see it twice once
  // the official results are in. Same event, same time, and a date within
  // a week (or none) is that swim, and the official date is the right one.
  dropLoggedTwice(logged,official){
    const val=t=>String(t||'').trim().split(':').reduce((a,p)=>a*60+parseFloat(p),0);
    const rows=Object.values(official||{}).filter(r=>r&&!r.relay);
    const out={};
    Object.entries(logged||{}).forEach(([id,e])=>{
      const twice=e&&rows.some(r=>{
        if(r.eventId!==e.eventId||Math.abs(val(r.time)-val(e.time))>0.001)return false;
        const a=this.parseEntryDate(e.date),b=this.parseEntryDate(r.date);
        return !a||!b||Math.abs(a-b)<=7*864e5;
      });
      if(!twice)out[id]=e;
    });
    return out;
  },
  // The next few meets still to come (a meet in progress counts), soonest
  // first, whatever order the coach's list is in.
  upcomingMeets(meets,todayISO,n){
    return (meets||[]).filter(m=>(m.dateEnd||m.dateStart)>=todayISO)
      .sort((a,b)=>a.dateStart<b.dateStart?-1:a.dateStart>b.dateStart?1:0).slice(0,n);
  },
  authErrMsg(err){
    const m={'auth/invalid-email':"That email doesn't look right.",'auth/user-not-found':'No account found for that email.','auth/wrong-password':'Wrong password.','auth/invalid-credential':'Email or password is incorrect.','auth/invalid-login-credentials':'Email or password is incorrect.','auth/too-many-requests':'Too many attempts — try again in a bit.','auth/email-already-in-use':'An account already exists for that email — try signing in instead.','auth/weak-password':'Password needs to be at least 6 characters.',
      // Without these, a dropped connection fell through to the generic
      // message below, which reads as "your password is wrong" when the
      // credentials were fine all along.
      'auth/network-request-failed':'No connection — check your internet and try again.',
      'auth/timeout':'That took too long — check your connection and try again.',
      'auth/internal-error':'Sign-in is having trouble right now — try again in a moment.',
      'auth/user-disabled':'That account has been turned off — ask your coach.',
      'unavailable':'No connection — check your internet and try again.',
      'deadline-exceeded':'That took too long — check your connection and try again.',
      'permission-denied':'That account isn’t set up to sign in — ask your coach.'};
    return m[err&&err.code]||'Something went wrong — try again.';
  }
  };
  // Browser: attaches to window (globalThis is window there), which is how
  // the component reaches it. Node: also exported, so these can be tested
  // directly without booting the app in a browser.
  root.ScotSwimCore = ScotSwimCore;
  if (typeof module !== 'undefined' && module.exports) module.exports = ScotSwimCore;
})(typeof globalThis !== 'undefined' ? globalThis : window);
