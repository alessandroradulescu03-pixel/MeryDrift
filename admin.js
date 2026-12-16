/* Area riservata Mery Drift: pensata per essere semplicissima da usare */
(function(){
  var SB_URL='https://klyeyqkdlndhmpqitpro.supabase.co';
  var SB_KEY='sb_publishable_FeisVJRvuwNEtSrGUNeE-w_EVaFysid';
  var sb=window.supabase.createClient(SB_URL,SB_KEY);

  var MESI=['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'];
  var GIORNI=['Domenica','Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato'];

  var $=function(id){return document.getElementById(id);};
  function el(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;}
  function btn(cls,txt,fn){var b=el('button',cls,txt);b.type='button';if(fn)b.addEventListener('click',fn);return b;}
  function pad(n){return (n<10?'0':'')+n;}
  function euro(c){return '€ '+(c%100?(c/100).toFixed(2).replace('.',','):String(c/100));}
  function hh(t){return t?String(t).slice(0,5):'';}
  function fascia(g){return g&&g.ora_inizio?hh(g.ora_inizio)+'–'+hh(g.ora_fine):'';}
  // a cosa è dedicata la fascia: lo sceglie l'admin, sul sito si vede così
  var TIPI={pista:'🏁 Pista dedicata (giri per conto proprio)',corso:'🎓 Dedicata ai corsi'};
  function tipoG(g){return g.tipo==='corso'?'corso':'pista';}
  function min(t){var p=String(t).split(':');return +p[0]*60+(+p[1]||0);}
  function hm(m){return pad(Math.floor(m/60)%24)+':'+pad(m%60);}
  function parts(s){var p=s.split('-');return {y:+p[0],m:+p[1]-1,d:+p[2]};}
  function giorno(s){var p=parts(s);return GIORNI[new Date(p.y,p.m,p.d).getDay()]+' '+p.d+' '+MESI[p.m];}
  function giornoAnno(s){return giorno(s)+' '+parts(s).y;}
  function oggi(){
    try{var o={};new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'})
      .formatToParts(new Date()).forEach(function(x){o[x.type]=x.value;});return o.year+'-'+o.month+'-'+o.day;}
    catch(e){var n=new Date();return n.getFullYear()+'-'+pad(n.getMonth()+1)+'-'+pad(n.getDate());}
  }
  function valida(p){return p.stato==='confermata'||p.stato==='pagata'||(p.stato==='in_attesa'&&p.scade_il&&new Date(p.scade_il)>new Date());}
  function pagata(p){return p.stato==='pagata'||p.pagato_in_pista;}
  function occupati(g){return g.prenotazioni.filter(valida).reduce(function(s,p){return s+p.posti;},0);}
  function centesimi(v){var n=parseFloat(String(v).replace(/\s|€/g,'').replace(',','.'));return isFinite(n)&&n>=0?Math.round(n*100):null;}
  function posti(n){return n+(n===1?' posto':' posti');}
  function quando(ts){
    if(!ts)return '';
    try{
      var d=new Date(ts),o={timeZone:'Europe/Rome'};
      var g=new Intl.DateTimeFormat('it-IT',Object.assign({weekday:'long',day:'numeric',month:'long'},o)).format(d);
      var h=new Intl.DateTimeFormat('it-IT',Object.assign({hour:'2-digit',minute:'2-digit'},o)).format(d);
      return g+' alle '+h;
    }catch(e){return new Date(ts).toLocaleString('it-IT');}
  }

  var toastT;
  function toast(msg,ko){var t=$('adToast');t.textContent=msg;t.className='ad-toast'+(ko?' ko':'');t.hidden=false;clearTimeout(toastT);toastT=setTimeout(function(){t.hidden=true;},3500);}

  var dati=[],passate=false,inModifica={},TODAY=oggi(),cerca='';
  // ricerca: senza maiuscole e senza accenti, sul nome o sul telefono
  function pulito(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').trim();}
  function trovato(x){
    if(!cerca)return true;
    var q=pulito(cerca),cifre=cerca.replace(/\D/g,'');
    return pulito(x.nome).indexOf(q)>-1||(cifre.length>=3&&String(x.telefono||'').replace(/\D/g,'').indexOf(cifre)>-1);
  }

  // ---------- accesso ----------
  function mostra(v){$('adLogin').hidden=v!=='login';$('adApp').hidden=v!=='app';$('adOut').hidden=v!=='app';}
  async function entra(session){
    if(!session){mostra('login');return;}
    var r=await sb.rpc('sono_admin');
    if(r.error||!r.data){
      await sb.auth.signOut();mostra('login');
      var e=$('loginErr');e.textContent='Questo account non può entrare qui. Chiedi a chi ha fatto il sito.';e.hidden=false;return;
    }
    mostra('app');carica();
  }
  $('lg-show').addEventListener('change',function(){$('lg-pass').type=this.checked?'text':'password';});
  $('loginForm').addEventListener('submit',async function(ev){
    ev.preventDefault();
    var e=$('loginErr'),b=$('loginBtn');e.hidden=true;
    var email=$('lg-email').value.trim(),pass=$('lg-pass').value;
    if(!email||!pass){e.textContent='Scrivi sia l\'email sia la password.';e.hidden=false;return;}
    b.disabled=true;b.textContent='Attendi…';
    var r=await sb.auth.signInWithPassword({email:email,password:pass});
    b.disabled=false;b.textContent='Entra';
    if(r.error){e.textContent='Email o password sbagliate. Controlla e riprova.';e.hidden=false;return;}
    $('lg-pass').value='';entra(r.data.session);
  });
  $('adOut').addEventListener('click',async function(){
    if(!confirm('Vuoi uscire?'))return;
    await sb.auth.signOut();dati=[];$('adDays').textContent='';
    location.href='../'; // torna alla home del sito
  });

  // ---------- dati ----------
  async function carica(){
    $('adMsg').textContent='Sto caricando le prenotazioni…';
    var r=await sb.from('giornate')
      .select('id,data,titolo,ora_inizio,ora_fine,tipo,posti_totali,prezzo_cent,attiva,motivo_chiusura,prenotazioni(id,nome,email,telefono,posti,stato,scade_il,pagato_in_pista,creata_il,tipo)')
      .order('data',{ascending:true}).order('ora_inizio',{ascending:true,nullsFirst:true});
    if(r.error){$('adMsg').textContent='Non riesco a caricare. Controlla internet e premi "Aggiorna".';return;}
    dati=r.data||[];
    dati.forEach(function(g){g.prenotazioni.sort(function(a,b){return a.creata_il<b.creata_il?-1:1;});});
    $('adMsg').textContent='';
    disegna();
  }

  function disegna(){
    var lista=cerca
      ?dati.filter(function(g){return g.data>=TODAY&&g.prenotazioni.some(trovato);}).concat(dati.filter(function(g){return g.data<TODAY&&g.prenotazioni.some(trovato);}).reverse())
      :passate
      ?dati.filter(function(g){return g.data<TODAY;}).reverse()
      :dati.filter(function(g){return g.data>=TODAY;});
    $('btnPassate').textContent=passate?'← Torna alle prossime giornate':'Vedi le giornate passate';
    $('btnPassate').parentNode.hidden=!!cerca;
    var box=$('adDays');box.textContent='';
    if(cerca){
      var n=lista.reduce(function(s,g){return s+g.prenotazioni.filter(trovato).length;},0);
      $('adMsg').textContent=n?('Trovate '+n+(n===1?' prenotazione':' prenotazioni')+' per «'+cerca.trim()+'» (anche nelle giornate passate)'):'Nessun cliente trovato con «'+cerca.trim()+'». Controlla come l\'hai scritto.';
      gruppi(lista).forEach(function(gs){box.appendChild(gs.length>1?schedaGruppo(gs):scheda(gs[0]));});
      return;
    }
    if(!lista.length){
      $('adMsg').textContent=passate?'Non ci sono giornate passate.':'Non ci sono giornate in programma. Premi "+ Aggiungi una giornata" per crearne una.';
      return;
    }
    $('adMsg').textContent='';
    gruppi(lista).forEach(function(gs){box.appendChild(gs.length>1?schedaGruppo(gs):scheda(gs[0]));});
  }

  // fasce dello stesso giorno e della stessa categoria = una sola scheda
  function gruppi(lista){
    var out=[],idx={};
    lista.forEach(function(g){
      var k=g.data+'|'+tipoG(g);
      if(!(k in idx)){idx[k]=out.length;out.push([]);}
      out[idx[k]].push(g);
    });
    out.forEach(function(gs){gs.sort(function(a,b){return min(a.ora_inizio||'00:00')-min(b.ora_inizio||'00:00');});});
    return out;
  }

  function contatore(o,tot,liberi,chiusa,etichetta){
    var num=el('div','ad-count');
    var big=el('p','ad-count-big');big.appendChild(el('b',null,o));big.appendChild(document.createTextNode(' su '+tot));
    num.appendChild(big);
    num.appendChild(el('p',null,etichetta));
    num.appendChild(el('p','ad-free'+(liberi===0?' zero':''),chiusa?'Chiusa':liberi===0?'Tutto pieno':'Ne restano '+liberi));
    return num;
  }

  // ---------- scheda con più fasce orarie ----------
  function schedaGruppo(gs){
    var g0=gs[0],tipo=tipoG(g0);
    var tutteChiuse=gs.every(function(g){return !g.attiva;});
    var stessoNome=gs.every(function(g){return g.titolo===g0.titolo&&g.prezzo_cent===g0.prezzo_cent;});
    var card=el('article','ad-day ad-group t-'+tipo+(tutteChiuse?' off':''));

    var head=el('header','ad-day-head'),t=el('div');
    t.appendChild(el('h2',null,giorno(g0.data)));
    t.appendChild(el('p','ad-day-tipo t-'+tipo,TIPI[tipo]));
    t.appendChild(el('p','ad-day-name',(stessoNome?g0.titolo+' · '+euro(g0.prezzo_cent)+' a persona · ':'')+gs.length+' fasce orarie'));
    head.appendChild(t);
    var o=0,tot=0,lib=0;
    gs.forEach(function(g){var x=occupati(g);o+=x;if(g.attiva){tot+=g.posti_totali;lib+=Math.max(0,g.posti_totali-x);}});
    head.appendChild(contatore(o,tot,lib,tutteChiuse,'posti prenotati in tutto'));
    card.appendChild(head);

    var wrap=el('div','ad-slots');
    gs.forEach(function(g){
      var s=el('section','ad-slot t-'+tipo+(g.attiva?'':' off'));
      var sh=el('div','ad-slot-head'),l=el('div');
      l.appendChild(el('p','ad-slot-time','🕒 '+(fascia(g)||'Tutto il giorno')));
      if(!stessoNome)l.appendChild(el('p','ad-slot-name',g.titolo+' · '+euro(g.prezzo_cent)+' a persona'));
      sh.appendChild(l);
      var x=occupati(g),r=el('div','ad-slot-num'),c=el('p','ad-slot-count');
      c.appendChild(el('b',null,x));c.appendChild(document.createTextNode(' su '+g.posti_totali));
      r.appendChild(c);
      var lb=Math.max(0,g.posti_totali-x);
      r.appendChild(el('p','ad-free'+(lb===0||!g.attiva?' zero':''),!g.attiva?'Chiusa':lb===0?'Tutto pieno':'Ne restano '+lb));
      sh.appendChild(r);s.appendChild(sh);
      corpo(g,s);
      wrap.appendChild(s);
    });
    card.appendChild(wrap);
    return card;
  }

  // ---------- scheda di una giornata ----------
  function scheda(g){
    var o=occupati(g),liberi=Math.max(0,g.posti_totali-o);
    var card=el('article','ad-day'+(g.attiva?'':' off'));

    // intestazione
    var head=el('header','ad-day-head');
    var t=el('div');
    t.appendChild(el('h2',null,giorno(g.data)));
    if(fascia(g))t.appendChild(el('p','ad-day-time','🕒 '+fascia(g)));
    t.appendChild(el('p','ad-day-tipo t-'+tipoG(g),TIPI[tipoG(g)]));
    t.appendChild(el('p','ad-day-name',g.titolo+' · '+euro(g.prezzo_cent)+' a persona'));
    head.appendChild(t);
    head.appendChild(contatore(o,g.posti_totali,liberi,false,'posti prenotati'));
    card.appendChild(head);
    corpo(g,card);
    return card;
  }

  // chiusura, persone e pulsanti di una giornata o di una fascia
  function corpo(g,card){
    var nome=fascia(g)&&card.classList.contains('ad-slot')?'fascia':'giornata';

    if(!g.attiva){
      var chiusa=el('div','ad-closed');
      if(g.motivo_chiusura){
        chiusa.appendChild(el('p',null,(nome==='fascia'?'Fascia chiusa':'Giornata chiusa')+'. Sul sito la gente vede: «Chiusa · '+g.motivo_chiusura+'».'));
      }else{
        chiusa.appendChild(el('p',null,'Prenotazioni chiuse: sul sito questa '+nome+' non si vede.'));
      }
      var vive=g.prenotazioni.filter(function(x){return x.stato==='confermata'||x.stato==='pagata';});
      if(vive.length)chiusa.appendChild(btn('ad-btn','✉️  Avvisa le '+vive.length+' persone prenotate',function(){avvisa(g,vive);}));
      chiusa.appendChild(btn('ad-btn','Riapri le prenotazioni',function(){salvaGiornata(g,{attiva:true,motivo_chiusura:null},'Prenotazioni riaperte');}));
      card.appendChild(chiusa);
    }

    // persone
    var valide=g.prenotazioni.filter(function(x){return (x.stato==='confermata'||x.stato==='pagata')&&trovato(x);});
    var annullate=g.prenotazioni.filter(function(x){return x.stato==='annullata'&&trovato(x);});
    if(!valide.length){
      card.appendChild(el('p','ad-empty',cerca?'Nessuna prenotazione attiva con questo nome: guarda tra le annullate qui sotto.':'Ancora nessuna prenotazione.'));
    }else{
      var ul=el('ul','ad-people');
      valide.forEach(function(x){ul.appendChild(persona(g,x));});
      card.appendChild(ul);
      if(!cerca){var daInc=valide.filter(function(x){return !pagata(x);}).reduce(function(s,x){return s+x.posti*g.prezzo_cent;},0);
      var inc=el('p','ad-money');
      inc.appendChild(document.createTextNode(daInc?'Ancora da incassare: ':'Hanno pagato tutti '));
      inc.appendChild(el('b',null,daInc?euro(daInc):'✓'));
      card.appendChild(inc);}
    }
    if(annullate.length){
      var dt=el('details','ad-cancelled');
      dt.appendChild(el('summary',null,'Prenotazioni annullate ('+annullate.length+')'));
      if(cerca&&!valide.length)dt.open=true;
      var ula=el('ul');
      annullate.forEach(function(x){ula.appendChild(el('li',null,x.nome+' · '+posti(x.posti)+' · '+(x.telefono||'')));});
      dt.appendChild(ula);card.appendChild(dt);
    }

    // pulsanti in fondo
    var foot=el('div','ad-foot');
    if(valide.length){
      foot.appendChild(btn('ad-btn','🖨  Stampa l\'elenco',function(){stampa(g);}));
      foot.appendChild(btn('ad-btn','📥  Scarica in Excel',function(){esporta(g);}));
    }
    foot.appendChild(btn('ad-btn','✏️  Modifica '+nome,function(){inModifica[g.id]=!inModifica[g.id];disegna();}));
    card.appendChild(foot);

    if(inModifica[g.id])card.appendChild(modifica(g));
  }

  function persona(g,x){
    var li=el('li','ad-person'+(pagata(x)?' paid':''));
    var info=el('div','ad-p-info');
    info.appendChild(el('p','ad-p-name',x.nome));
    info.appendChild(el('p','ad-p-seats',posti(x.posti)+' · '+euro(x.posti*g.prezzo_cent)));
    if(x.creata_il)info.appendChild(el('p','ad-p-when','🕒 Ha prenotato '+quando(x.creata_il)));
    li.appendChild(info);

    var contatti=el('div','ad-p-contact');
    if(x.telefono){var tel=el('a','ad-btn','📞  '+x.telefono);tel.href='tel:'+x.telefono.replace(/[^\d+]/g,'');contatti.appendChild(tel);}
    var em=el('a','ad-btn','✉️  Scrivi email');em.href='mailto:'+x.email;em.title=x.email;contatti.appendChild(em);
    li.appendChild(contatti);

    var pay=el('div','ad-p-pay');
    if(x.stato==='pagata'){
      pay.appendChild(el('p','ad-paid','✓ Ha già pagato online'));
    }else if(x.pagato_in_pista){
      pay.appendChild(el('p','ad-paid','✓ Ha pagato'));
      pay.appendChild(btn('ad-link','Mi sono sbagliato, non ha pagato',function(){segnaPagato(x,false);}));
    }else{
      pay.appendChild(btn('ad-pay','Segna che ha pagato',function(){segnaPagato(x,true);}));
    }
    pay.appendChild(btn('ad-link danger','Annulla prenotazione',function(){annulla(g,x);}));
    li.appendChild(pay);
    return li;
  }

  async function segnaPagato(x,si){
    var r=await sb.from('prenotazioni').update({pagato_in_pista:si}).eq('id',x.id);
    if(r.error){toast('Non sono riuscito a salvare. Riprova.',true);return;}
    x.pagato_in_pista=si;disegna();toast(si?'Fatto: '+x.nome+' ha pagato ✓':'Ok, segnato come non pagato');
  }
  async function annulla(g,x){
    if(!confirm('Vuoi davvero annullare la prenotazione di '+x.nome+' ('+posti(x.posti)+')?\n\nI posti tornano liberi sul sito.'))return;
    var r=await sb.from('prenotazioni').update({stato:'annullata'}).eq('id',x.id);
    if(r.error){toast('Non sono riuscito ad annullare. Riprova.',true);return;}
    x.stato='annullata';disegna();toast('Prenotazione annullata, i posti sono di nuovo liberi');
  }

  // ---------- modifica giornata ----------
  function modifica(g){
    var f=el('form','ad-edit');f.noValidate=true;
    f.appendChild(el('h3',null,fascia(g)?'Modifica fascia '+fascia(g):'Modifica giornata'));
    var box=el('div','ad-fields');
    function campo(lab,val,tipo,attrs){
      var w=el('div','field'),id='e-'+g.id+'-'+tipo+lab.length;
      var l=el('label',null,lab);l.htmlFor=id;
      var i=el('input');i.id=id;i.type=tipo;i.value=val;
      Object.keys(attrs||{}).forEach(function(k){i.setAttribute(k,attrs[k]);});
      w.appendChild(l);w.appendChild(i);box.appendChild(w);return i;
    }
    var ti=campo('Nome della giornata',g.titolo,'text',{maxlength:'60'});
    var po=campo('Quanti posti in tutto',g.posti_totali,'number',{min:'1',max:'500',inputmode:'numeric'});
    var pr=campo('Prezzo a persona (in euro)',String(g.prezzo_cent/100).replace('.',','),'text',{inputmode:'decimal'});
    var oi=campo('Dalle ore (vuoto = tutto il giorno)',hh(g.ora_inizio),'time',{step:'300'});
    var of=campo('Alle ore',hh(g.ora_fine),'time',{step:'300'});
    var wt=el('div','field'),lt=el('label',null,'A cosa è dedicata'),st=el('select');st.id='e-'+g.id+'-tipo';lt.htmlFor=st.id;
    Object.keys(TIPI).forEach(function(k){var o=el('option',null,TIPI[k]);o.value=k;if(tipoG(g)===k)o.selected=true;st.appendChild(o);});
    wt.appendChild(lt);wt.appendChild(st);box.appendChild(wt);
    f.appendChild(box);
    var err=el('p','ad-err');err.hidden=true;err.setAttribute('role','alert');f.appendChild(err);
    var row=el('div','ad-row-btns');
    var sv=el('button','ad-big','Salva le modifiche');sv.type='submit';row.appendChild(sv);
    row.appendChild(btn('ad-btn','Lascia stare',function(){inModifica[g.id]=false;disegna();}));
    f.appendChild(row);

    var extra=el('div','ad-edit-extra');
    if(g.attiva){
      var scelte=el('div','ad-chiudi');scelte.hidden=true;
      scelte.appendChild(el('p','ad-chiudi-q','Perché chiudi? La gente vedrà il motivo sul calendario del sito.'));
      function chiudi(motivo){
        inModifica[g.id]=false;
        salvaGiornata(g,{attiva:false,motivo_chiusura:motivo},motivo?'Giornata chiusa: '+motivo:'Prenotazioni chiuse');
      }
      ['🌧  Pioggia','🚧  Pista non agibile','🔧  Lavori in pista'].forEach(function(t){
        scelte.appendChild(btn('ad-btn',t,function(){chiudi(t.replace(/^\S+\s+/,''));}));
      });
      scelte.appendChild(btn('ad-btn','✏️  Scrivo io il motivo',function(){
        var m=prompt('Scrivi il motivo della chiusura (es. "Evento privato"):','');
        if(m&&m.trim())chiudi(m.trim().slice(0,80));
      }));
      scelte.appendChild(btn('ad-link','Chiudi senza dire niente (la giornata sparisce dal sito)',function(){
        if(confirm('Chiudere senza motivo? Sul sito la giornata non si vedrà più.'))chiudi(null);
      }));
      extra.appendChild(btn('ad-link','Chiudi questa giornata (pioggia, pista non agibile…)',function(){scelte.hidden=!scelte.hidden;}));
      extra.appendChild(scelte);
    }
    if(!g.prenotazioni.length)extra.appendChild(btn('ad-link danger','Elimina questa giornata',function(){elimina(g);}));
    f.appendChild(extra);

    f.addEventListener('submit',function(ev){
      ev.preventDefault();err.hidden=true;
      var t=ti.value.trim(),n=parseInt(po.value,10),c=centesimi(pr.value);
      if(t.length<2){err.textContent='Scrivi il nome della giornata.';err.hidden=false;return;}
      if(!(n>=1)){err.textContent='I posti devono essere almeno 1.';err.hidden=false;return;}
      if(c===null){err.textContent='Il prezzo non è scritto bene. Scrivi solo il numero, per esempio 50.';err.hidden=false;return;}
      var a=oi.value,b=of.value;
      if(!!a!==!!b){err.textContent='Scrivi sia l\'ora di inizio sia quella di fine (oppure lasciale vuote tutte e due).';err.hidden=false;return;}
      if(st.value!==tipoG(g)&&valideG(g).length&&!confirm('Ci sono già persone prenotate in questa fascia. Vuoi davvero cambiarla in «'+TIPI[st.value].replace(/^\S+\s/,'')+'»? Ricordati di avvisarle.'))return;
      if(a&&min(b)<=min(a)){err.textContent='L\'ora di fine deve venire dopo quella di inizio.';err.hidden=false;return;}
      var o=occupati(g);
      if(n<o){err.textContent='Ci sono già '+o+' posti prenotati: i posti in tutto non possono essere meno di '+o+'.';err.hidden=false;return;}
      inModifica[g.id]=false;
      salvaGiornata(g,{titolo:t,posti_totali:n,prezzo_cent:c,ora_inizio:a||null,ora_fine:b||null,tipo:st.value},'Modifiche salvate ✓');
    });
    return f;
  }

  async function salvaGiornata(g,campi,ok){
    var r=await sb.from('giornate').update(campi).eq('id',g.id);
    if(r.error){toast('Non sono riuscito a salvare. Riprova.',true);return;}
    Object.keys(campi).forEach(function(k){g[k]=campi[k];});
    dati.sort(function(x,y){var p=x.data+(x.ora_inizio||''),q=y.data+(y.ora_inizio||'');return p<q?-1:p>q?1:0;});
    disegna();toast(ok);
  }
  // email a tutti i prenotati di una giornata chiusa (si apre il programma di posta)
  function avvisa(g,lista){
    var bcc=lista.map(function(x){return x.email;}).filter(Boolean).join(',');
    var ogg='Mery Drift · '+giorno(g.data)+(fascia(g)?' '+fascia(g):'')+': giornata chiusa';
    var testo='Ciao,\n\npurtroppo la giornata di '+giornoAnno(g.data)+(fascia(g)?', fascia '+fascia(g):'')+' ('+g.titolo+') è chiusa'+(g.motivo_chiusura?': '+g.motivo_chiusura.toLowerCase():'')+'.\n\n'+
      'Se avevi già pagato ti rimborsiamo tutto, oppure ti spostiamo su un\'altra data: rispondi a questa mail o chiamaci al 340 102 0863.\n\n'+
      'Avvisi e nuove date nelle storie su Instagram @merydrift.\n\nA presto in pista!\nMery Drift';
    location.href='mailto:?bcc='+encodeURIComponent(bcc)+'&subject='+encodeURIComponent(ogg)+'&body='+encodeURIComponent(testo);
  }

  async function elimina(g){
    if(!confirm('Vuoi davvero eliminare '+(fascia(g)?'la fascia '+fascia(g)+' di ':'la giornata di ')+giorno(g.data)+'?'))return;
    var r=await sb.from('giornate').delete().eq('id',g.id);
    if(r.error){toast('Non posso eliminarla: qualcuno ha già prenotato.',true);carica();return;}
    dati=dati.filter(function(x){return x.id!==g.id;});disegna();toast('Giornata eliminata');
  }

  // ---------- nuova giornata (con fasce orarie) ----------
  // ogni fascia diventa una riga di "giornate" con i suoi posti; nessuna fascia = tutto il giorno
  function rigaFascia(da,a,tipo){
    var r=el('div','ad-fascia');
    var i1=el('input');i1.type='time';i1.step='300';i1.value=da||'';i1.setAttribute('aria-label','Dalle ore');
    var i2=el('input');i2.type='time';i2.step='300';i2.value=a||'';i2.setAttribute('aria-label','Alle ore');
    var sl=el('select');sl.setAttribute('aria-label','A cosa è dedicata la fascia');
    Object.keys(TIPI).forEach(function(k){var o=el('option',null,TIPI[k]);o.value=k;sl.appendChild(o);});sl.value=tipo||$('ng-tipo').value;
    r.appendChild(el('span','ad-f-lab','Dalle'));r.appendChild(i1);r.appendChild(el('span','ad-f-lab','alle'));r.appendChild(i2);r.appendChild(sl);
    r.appendChild(btn('ad-link danger','Togli',function(){r.remove();contaFasce();}));
    $('ng-fasce').appendChild(r);contaFasce();return r;
  }
  function righeFasce(){return [].slice.call($('ng-fasce').querySelectorAll('.ad-fascia'));}
  function contaFasce(){
    var n=righeFasce().length;
    $('ng-fasce-vuoto').hidden=n>0;
    $('ng-tipo-lab').textContent=n?'A cosa è dedicata? (vale per le nuove fasce, poi puoi cambiarla in ognuna)':'A cosa è dedicata?';
    $('ng-posti-lab').textContent=n>1?'Quanti posti per ogni fascia?':'Quanti posti?';
  }
  $('ng-addFascia').addEventListener('click',function(){
    // la nuova fascia parte dove finisce l'ultima e dura uguale
    var rs=righeFasce(),last=rs[rs.length-1],da='',a='',tp=last?last.querySelector('select').value:'';
    if(last){var x=last.querySelectorAll('input');if(x[0].value&&x[1].value){var d=min(x[1].value)-min(x[0].value);da=x[1].value;if(min(da)+d<24*60)a=hm(min(da)+d);}}
    else{da='10:00';a='12:00';}
    var r=rigaFascia(da,a,tp);r.querySelector('input').focus();
  });
  $('btnNuova').addEventListener('click',function(){
    $('nuovaForm').hidden=false;
    if(!$('ng-data').value){var t=parts(TODAY),d=new Date(t.y,t.m,t.d);d.setDate(d.getDate()+((6-d.getDay()+7)%7||7));$('ng-data').value=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
    contaFasce();
    $('nuovaForm').scrollIntoView({behavior:'smooth',block:'start'});
  });
  $('nuovaAnnulla').addEventListener('click',function(){$('nuovaForm').hidden=true;$('nuovaErr').hidden=true;});
  $('nuovaForm').addEventListener('submit',async function(ev){
    ev.preventDefault();
    var e=$('nuovaErr');e.hidden=true;
    function no(m){e.textContent=m;e.hidden=false;}
    var data=$('ng-data').value,t=$('ng-titolo').value.trim(),n=parseInt($('ng-posti').value,10),c=centesimi($('ng-prezzo').value);
    if(!data)return no('Scegli il giorno.');
    if(data<TODAY)return no('Questo giorno è già passato. Scegline uno nel futuro.');
    if(t.length<2)return no('Scrivi il nome della giornata.');
    if(!(n>=1))return no('I posti devono essere almeno 1.');
    if(c===null)return no('Il prezzo non è scritto bene. Scrivi solo il numero, per esempio 50.');
    var fasce=[];
    for(var i=0,rs=righeFasce();i<rs.length;i++){
      var x=rs[i].querySelectorAll('input'),a=x[0].value,b=x[1].value;
      if(!a&&!b)continue;
      if(!a||!b)return no('Nella fascia '+(i+1)+' manca un orario: scrivi sia l\'inizio sia la fine.');
      if(min(b)<=min(a))return no('Nella fascia '+(i+1)+' l\'ora di fine deve venire dopo quella di inizio.');
      fasce.push({a:a,b:b,t:rs[i].querySelector('select').value});
    }
    fasce.sort(function(x,y){return min(x.a)-min(y.a);});
    for(var k=1;k<fasce.length;k++)if(min(fasce[k].a)<min(fasce[k-1].b))return no('Le fasce '+fasce[k-1].a+'–'+fasce[k-1].b+' e '+fasce[k].a+'–'+fasce[k].b+' si sovrappongono.');
    var righe=(fasce.length?fasce:[null]).map(function(f){return {data:data,titolo:t,tipo:f?f.t:$('ng-tipo').value,posti_totali:n,prezzo_cent:c,ora_inizio:f?f.a:null,ora_fine:f?f.b:null};});
    var r=await sb.from('giornate').insert(righe);
    if(r.error)return no('Non sono riuscito a salvarla. Riprova.');
    $('nuovaForm').hidden=true;$('ng-data').value='';
    toast(fasce.length>1?fasce.length+' fasce aggiunte: si possono già prenotare dal sito ✓':'Giornata aggiunta: si può già prenotare dal sito ✓');
    passate=false;carica();
  });

  // ---------- stampa ed Excel ----------
  function valideG(g){return g.prenotazioni.filter(function(x){return x.stato==='confermata'||x.stato==='pagata';});}
  function righe(g){return g.prenotazioni.filter(function(x){return x.stato==='confermata'||x.stato==='pagata';});}
  function stampa(g){
    var s=$('stampa');s.textContent='';
    s.appendChild(el('h1',null,'Mery Drift · '+giornoAnno(g.data)+(fascia(g)?' · '+fascia(g):'')));
    s.appendChild(el('p',null,TIPI[tipoG(g)].replace(/^\S+\s/,'')+' · '+g.titolo+' · Posti prenotati: '+occupati(g)+' su '+g.posti_totali));
    var tb=el('table'),hr=el('tr');
    ['N.','Nome','Telefono','Posti','Da pagare','Presente'].forEach(function(h){hr.appendChild(el('th',null,h));});
    tb.appendChild(hr);
    righe(g).forEach(function(x,i){
      var tr=el('tr');
      [i+1,x.nome,x.telefono||'',x.posti,pagata(x)?'Pagato':euro(x.posti*g.prezzo_cent),'☐'].forEach(function(v){tr.appendChild(el('td',null,v));});
      tb.appendChild(tr);
    });
    s.appendChild(tb);
    window.print();
  }
  function esporta(g){
    var r=[['Data','Fascia oraria','Dedicata a','Giornata','Nome','Telefono','Email','Posti','Importo','Pagato','Prenotata il']];
    righe(g).forEach(function(x){
      r.push([giornoAnno(g.data),fascia(g)||'Tutto il giorno',tipoG(g)==='corso'?'Corsi':'Pista per conto proprio',g.titolo,x.nome,x.telefono||'',x.email,x.posti,(x.posti*g.prezzo_cent/100).toFixed(2).replace('.',','),x.stato==='pagata'?'Sì, online':x.pagato_in_pista?'Sì':'No',quando(x.creata_il)]);
    });
    var csv='﻿'+r.map(function(row){return row.map(function(v){v=String(v);if(/^[=+\-@]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"';}).join(';');}).join('\r\n');
    var a=el('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    a.download='prenotazioni-'+g.data+(g.ora_inizio?'-'+hh(g.ora_inizio).replace(':',''):'')+'.csv';document.body.appendChild(a);a.click();
    setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},500);
    toast('File scaricato: lo trovi nella cartella Download');
  }

  var cercaT;
  $('cerca').addEventListener('input',function(){
    var v=this.value;$('cercaVia').hidden=!v;
    clearTimeout(cercaT);cercaT=setTimeout(function(){cerca=v.trim()?v:'';disegna();},200);
  });
  $('cercaVia').addEventListener('click',function(){
    $('cerca').value='';cerca='';this.hidden=true;disegna();$('cerca').focus();
  });

  $('btnAggiorna').addEventListener('click',function(){carica().then(function(){toast('Aggiornato ✓');});});
  $('btnPassate').addEventListener('click',function(){passate=!passate;disegna();window.scrollTo({top:0,behavior:'smooth'});});
  document.addEventListener('visibilitychange',function(){if(!document.hidden&&!$('adApp').hidden)carica();});

  sb.auth.getSession().then(function(r){entra(r.data.session);});
})();
