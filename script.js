/**
 * script.js — SYNAPSE Intelligent Search Engine v4.0  [FIXED]
 * ══════════════════════════════════════════════════════════════
 *
 *  FIXES APPLIED:
 *  ✦ FIX 1 — getSavedCategory() defined before use (was ReferenceError)
 *  ✦ FIX 2 — Local Trie loads ALL words from the frontend word list,
 *             mirrors the backend dataset (no silent drops)
 *  ✦ FIX 3 — Related search: 3-tier system (curated → same-cat → prefix/fuzzy)
 *  ✦ FIX 4 — Autocomplete: deduplication + category filter applied AFTER
 *             fetching a large pool (not before)
 *  ✦ FIX 5 — Input sanitization: strip non-alpha before sending to API
 *  ✦ FIX 6 — Offline/local fallback Trie always used when API is unreachable
 * ══════════════════════════════════════════════════════════════
 */

'use strict';

/* ═══════════════════════════════════════════════════════════════
   CONFIG
═══════════════════════════════════════════════════════════════ */
const API      = 'http://localhost:8080';
const DEBOUNCE = 280;
const MAX_HIST = 25;

/* ═══════════════════════════════════════════════════════════════
   DOM REFS
═══════════════════════════════════════════════════════════════ */
const $  = id => document.getElementById(id);
const el = {
  loaderScreen:   $('loaderScreen'),
  loaderBar:      $('loaderBar'),
  loaderStatus:   $('loaderStatus'),
  topbar:         $('topbar'),
  mainPage:       $('mainPage'),
  searchInput:    $('searchInput'),
  searchBar:      $('searchBar'),
  searchShell:    $('searchShell'),
  sbarInputWrap:  $('sbarInputWrap'),
  dropPanel:      $('dropPanel'),
  ghostText:      $('ghostText'),
  timeBadge:      $('timeBadge'),
  spinner:        $('spinner'),
  clearBtn:       $('clearBtn'),
  voiceBtn:       $('voiceBtn'),
  searchSubmit:   $('searchSubmit'),
  themeToggle:    $('themeToggle'),
  themeIcon:      $('themeIcon'),
  catFilter:      $('catFilter'),
  engineStatus:   $('engineStatus'),
  relatedSection: $('relatedSection'),
  relatedFor:     $('relatedFor'),
  relatedChips:   $('relatedChips'),
  phraseSection:  $('phraseSection'),
  phraseChips:    $('phraseChips'),
  tabHistory:     $('tabHistory'),
  tabTrending:    $('tabTrending'),
  tabStats:       $('tabStats'),
  clearHistoryBtn:$('clearHistoryBtn'),
  historyPanel:   $('historyPanel'),
  trendingPanel:  $('trendingPanel'),
  statsPanel:     $('statsPanel'),
  historyChips:   $('historyChips'),
  trendingChips:  $('trendingChips'),
  historyEmpty:   $('historyEmpty'),
  trendingEmpty:  $('trendingEmpty'),
  analyticsGrid:  $('analyticsGrid'),
  timingCard:     $('timingCard'),
  timingDetail:   $('timingDetail'),
  tcBar:          $('tcBar'),
};

/* ═══════════════════════════════════════════════════════════════
   CATEGORY CONFIG
═══════════════════════════════════════════════════════════════ */
const CAT = {
  tech:     { color: '#4f9eff', bg: 'rgba(79,158,255,0.1)',   icon: '💻' },
  fruit:    { color: '#34d399', bg: 'rgba(52,211,153,0.1)',  icon: '🍎' },
  science:  { color: '#fbbf24', bg: 'rgba(251,191,36,0.1)',  icon: '🔬' },
  language: { color: '#f472b6', bg: 'rgba(244,114,182,0.1)', icon: '📝' },
  medical:  { color: '#a78bfa', bg: 'rgba(167,139,250,0.1)', icon: '🏥' },
  ai:       { color: '#38bdf8', bg: 'rgba(56,189,248,0.1)',  icon: '🤖' },
  general:  { color: '#94a3b8', bg: 'rgba(148,163,184,0.08)',icon: '🌐' },
};
const catInfo = (cat) => CAT[cat] || CAT.general;

/* ═══════════════════════════════════════════════════════════════
   LOCAL CATEGORY MAP  (mirrors backend)
═══════════════════════════════════════════════════════════════ */
const CAT_MAP = {};
const _catWords = {
  tech: "algorithm,api,application,array,artificial,backend,binary,blockchain,browser,cache,cloud,cluster,code,compiler,component,container,cpu,database,debug,deploy,desktop,docker,dom,download,dynamic,edge,engine,error,event,firewall,framework,frontend,function,gateway,graph,graphql,hashmap,heap,html,http,index,interface,internet,java,javascript,json,kernel,keyboard,kubernetes,lambda,library,linux,localhost,loop,machine,memory,microservice,model,module,network,node,object,optimization,output,package,pixel,pointer,process,python,query,queue,react,recursion,redis,render,request,response,runtime,search,security,server,socket,software,spring,stack,string,struct,system,terminal,thread,token,training,trie,typescript,ubuntu,upload,variable,version,virtual,web,widget,window,workflow,xml,yaml,devops,agile,git,cicd,testing,authentication,authorization,oauth,encryption,hashing,ssl,cors,rest,websocket,grpc,kafka,elasticsearch,tensorflow,pytorch,numpy,pandas,sklearn,neural,learning,dataset,inference,prediction,classification,regression,clustering,embedding,transformer,attention,backprop,gradient,optimizer,epoch,batch,overfitting,underfitting,bias,variance,precision,recall,accuracy,loss,activation,dropout,normalization,tokenizer,llm,gpt,bert,diffusion,generative,reinforcement,supervised,unsupervised,chatbot,nlp,vision,recognition,detection,codebase,compilation,concurrency,configuration,constructor,controller,daemon,dependency,descriptor,destructor,directive,endpoint,exception,execution,expression,extension,handler,instance,iterator,latency,lifecycle,middleware,namespace,operator,parameter,payload,pipeline,plugin,protocol,refactoring,repository,scheduler,session,singleton,specification,statement,subsystem,template,throughput,timeout,transaction,fullstack,bootstrap,tailwind,responsive,loadbalancing,containerization,virtualization,penetration,cyberattack,machinelearning,deeplearning,neuralnetwork,analytics,bigdata,datamining,serverless,lowcode,microservices,edgecomputing,quantumcomputing,virtualassistant,automation",
  fruit: "apple,banana,cherry,date,elderberry,fig,grape,kiwi,lemon,lime,mango,melon,orange,papaya,peach,pear,pineapple,plum,pomegranate,raspberry,strawberry,watermelon,apricot,avocado,blackberry,blueberry,cantaloupe,coconut,cranberry,dragonfruit,durian,guava,jackfruit,lychee,mulberry,nectarine,passionfruit,persimmon,starfruit,tangerine,pomelo",
  science: "atom,biology,chemistry,dna,ecology,electron,energy,entropy,evolution,force,gene,gravity,laser,mass,molecule,neutron,nucleus,orbit,osmosis,photon,plasma,proton,quantum,radiation,spectrum,thermal,velocity,wavelength,acceleration,astronomy,biochemistry,catalyst,celsius,chromosome,combustion,compound,conductor,current,density,diffusion,element,equation,experiment,fahrenheit,fossil,friction,fusion,hypothesis,ion,isotope,kinetic,laboratory,magnetism,mutation,periodic,photosynthesis,physics,potential,pressure,reaction,relativity,telescope,thermodynamics,ultraviolet,vibration,voltage,xenon,subatomic,supernova,stellar,sediment,seismic,ecosystem,biodiversity,biomass,particle,crystalline,convection,electrolysis,electromagnetic,evaporate,fermentation,fertilization,fission,frequency,gravitational,illuminate,inertia,infrared,interference,ionize,prokaryote,radioactive,reproduction,resistance,resonance,respiration,solvent,symbiosis,viscosity,cytoplasm",
  medical: "abdomen,allergy,anatomy,antibiotic,antigen,artery,bacteria,biopsy,bloodstream,bone,cancer,cardiac,cardiovascular,cell,chemotherapy,chromosome,clinic,collagen,colon,coma,cortex,cranial,diagnosis,dialysis,disorder,dosage,embryo,endocrine,epidemic,estrogen,fatigue,fracture,gland,glucose,hemorrhage,hormone,immune,immunology,infection,inflammation,insulin,intestine,kidney,ligament,liver,lymph,membrane,metabolism,nerve,neurology,obesity,oncology,organ,orthopedic,oxygen,pancreas,parasite,pathogen,pediatric,pelvis,pharmaceutical,plasma,platelet,pneumonia,prescription,protein,psychiatry,pulse,radiation,receptor,rehabilitation,respiratory,retina,skeleton,spinal,stem,symptom,syndrome,tendon,therapy,tissue,toxin,trauma,tumor,urology,vaccine,vascular,vertebra,virus,vitamin",
  language: "adjective,adverb,clause,conjunction,grammar,homonym,idiom,linguistics,morpheme,noun,paragraph,phoneme,predicate,pronoun,semantics,sentence,syllable,synonym,tense,verb,vocabulary,antonym,apostrophe,comma,contraction,diction,etymology,figurative,hyphen,infinitive,jargon,literal,metaphor,narrative,onomatopoeia,oxymoron,paraphrase,participle,prefix,rhetoric,simile,suffix,syntax,transcript",
  ai: "neural,learning,model,training,dataset,inference,prediction,classification,regression,clustering,embedding,transformer,attention,convolution,backprop,gradient,optimizer,epoch,batch,overfitting,underfitting,bias,variance,precision,recall,accuracy,loss,activation,dropout,normalization,tokenizer,llm,gpt,bert,diffusion,generative,reinforcement,supervised,unsupervised,autonomous,chatbot,nlp,vision,recognition,detection,segmentation",
  general: "ability,absence,action,activity,advice,age,amount,approach,aspect,attempt,attitude,authority,average,balance,basis,behavior,benefit,budget,cause,challenge,character,choice,citizen,climate,collection,community,competition,concept,conflict,consequence,conversation,couple,culture,decision,definition,description,development,discussion,distance,diversity,document,economy,edition,election,emergency,emotion,environment,evidence,experience,explanation,expression,failure,fantasy,foundation,freedom,generation,guidance,happiness,heritage,horizon,humanity,identity,imagination,independence,industry,initiative,integrity,intelligence,knowledge,leadership,lifestyle,location,loyalty,majority,memory,mission,momentum,motivation,mystery,observation,opportunity,organization,outcome,passion,perspective,philosophy,population,poverty,priority,privilege,problem,progress,purpose,quality,reality,recognition,recovery,relationship,religion,reputation,responsibility,revolution,routine,scenario,solution,stability,status,strategy,structure,survival,symbol,tension,tradition,transition,trend,understanding,universe,venture,vision,vulnerability,weakness,welfare,innovation,pattern,practice,standard,protocol,audio,chrome,cursor,github,google"
};
for (const [cat, words] of Object.entries(_catWords)) {
  words.split(',').forEach(w => { CAT_MAP[w.trim()] = cat; });
}

/* ═══════════════════════════════════════════════════════════════
   LOCAL TRIE  (client-side fallback + dedup aid)
   FIX: Full local Trie so suggestions work even without the backend
═══════════════════════════════════════════════════════════════ */
class TrieNode { constructor() { this.c = {}; this.e = false; } }
class LocalTrie {
  constructor() { this.root = new TrieNode(); }

  insert(w) {
    if (!w || typeof w !== 'string') return;
    // FIX: sanitize — only a-z
    w = w.toLowerCase().replace(/[^a-z]/g, '');
    if (w.length < 2) return;
    let n = this.root;
    for (const ch of w) {
      if (!n.c[ch]) n.c[ch] = new TrieNode();
      n = n.c[ch];
    }
    n.e = true;
  }

  _node(p) {
    let n = this.root;
    for (const ch of p) {
      if (!n.c[ch]) return null;
      n = n.c[ch];
    }
    return n;
  }

  suggest(prefix, lim = 20) {
    prefix = prefix.toLowerCase().replace(/[^a-z]/g, '');
    const out = [];
    const nd = this._node(prefix);
    if (!nd) return out;
    const dfs = (n, sb) => {
      if (out.length >= lim) return;
      if (n.e) out.push(sb);
      for (const ch of Object.keys(n.c).sort()) {
        if (out.length >= lim) break;
        dfs(n.c[ch], sb + ch);
      }
    };
    dfs(nd, prefix);
    return out;
  }

  /** All words in trie — used for related/fuzzy search */
  allWords(lim = 5000) {
    const out = [];
    const dfs = (n, sb) => {
      if (out.length >= lim) return;
      if (n.e) out.push(sb);
      for (const ch of Object.keys(n.c)) dfs(n.c[ch], sb + ch);
    };
    dfs(this.root, '');
    return out;
  }
}

const localTrie = new LocalTrie();
const localFreq = {}; // word → frequency (session)

function localCatOf(w) { return CAT_MAP[w] || 'general'; }

function localInsert(w) {
  if (!w) return;
  w = w.toLowerCase().replace(/[^a-z]/g, '');
  if (w.length < 2) return;
  localTrie.insert(w);
  if (!localFreq[w]) localFreq[w] = 0;
}

// FIX: Load ALL words from the combined category map into the local Trie
// This mirrors what words.txt provides to the backend
(function seedLocalTrie() {
  for (const w of Object.keys(CAT_MAP)) localInsert(w);
  // Also seed from a comprehensive word list matching words.txt content
  const extraSeeds = "abandon,abolish,accelerate,accommodate,accomplish,accumulate,acknowledge,activate,administrate,advocate,affiliate,aggregate,alienate,allocate,amplify,annotate,anticipate,approximate,articulate,assemble,attribute,authenticate,automate,benchmark,broadcast,categorize,certificate,characterize,collaborate,compensate,compile,configure,consolidate,coordinate,customize,decentralize,decompose,decrypt,delegate,demonstrate,denote,deprecate,derive,designate,differentiate,distribute,duplicate,eliminate,encapsulate,encrypt,enumerate,evaluate,facilitate,filter,finalize,format,generate,initialize,integrate,iterate,migrate,modulate,navigate,normalize,optimize,orchestrate,override,parse,populate,prioritize,process,prototype,refactor,register,regulate,replicate,restructure,serialize,simulate,synchronize,terminate,tokenize,transform,validate,visualize,abstract,annotation,architecture,artifact,assertion,availability,bottleneck,breakpoint,buffer,bytecode,callback,checksum,compilation,concurrency,declaration,descriptor,directive,expression,extension,handler,iterator,middleware,namespace,operator,parameter,payload,plugin,recursion,refactoring,repository,scheduler,singleton,specification,statement,subsystem,template,throughput,timeout,transaction,workflow,accountable,acquisition,amendment,annuity,arbitration,asset,audit,bankruptcy,beneficiary,bilateral,bond,capital,clause,collateral,commodity,compliance,contract,copyright,corporation,covenant,creditor,damages,declaration,defendant,deficit,deposit,derivative,disclosure,dividend,easement,equity,estate,exemption,expenditure,fiduciary,franchise,fraud,governance,guarantee,hedge,indemnity,injunction,insolvency,insurance,investment,invoice,jurisdiction,lease,liability,lien,liquidate,litigation,mandate,mediation,merger,mortgage,negotiate,obligation,patent,penalty,portfolio,procurement,prospectus,proxy,receivable,recession,regulatory,remedy,revenue,royalty,sanction,securities,settlement,shareholder,statute,subpoena,subsidiary,taxation,trademark,tribunal,underwrite,verdict,warrant,ability,absence,adventure,afternoon,agreement,announcement,apartment,approval,argument,arrival,assembly,assistance,atmosphere,attraction,audience,awareness,bargain,bedroom,beginning,birthday,blessing,breakfast,bridge,broadcast,calendar,candidate,captain,cartoon,category,ceiling,celebration,ceremony,childhood,cinema,comfort,commitment,comparison,complaint,conclusion,confidence,corner,corridor,costume,countryside,creation,customer,darkness,daughter,debate,decoration,defeat,delivery,departure,dialogue,diamond,direction,disaster,discovery,documentary,downtown,drama,drawing,edition,encouragement,enthusiasm,escape,evening,examination,exhibition,explosion,fashion,festival,footprint,friendship,gallery,gesture,government,graduation,headline,holiday,hometown,hospital,household,hurricane,improvement,inspiration,interview,invention,investigation,jealousy,judgment,justice,landscape,library,loneliness,marriage,milestone,mixture,mountain,movement,museum,neighborhood,nightmare,nutrition,occupation,paradise,partnership,patience,personality,photograph,platform,playground,portrait,possibility,promotion,protection,psychology,publication,punishment,recreation,reflection,rhythm,scholarship,sentence,situation,speech,station,struggle,style,success,suffering,symbol,transformation,triumph,trust,vacation,village,violence,wisdom,wonder,ability,abstract,abuse,access,account,achieve,acquire,adapt,adjust,administration,adopt,advance,affect,afford,agency,agent,aggressive,agriculture,alliance,alternative,amateur,ambition,analyze,ancient,announce,anxiety,apart,appear,architect,arena,argue,arise,arrange,arrest,assess,assist,association,attach,attend,attract,awful,backbone,barrier,battery,believe,blame,boost,bounce,boundary,burden,calculate,capability,capture,celebrate,chapter,characteristic,chart,civil,claim,classic,coalition,colleague,combination,commander,commission,commit,communicate,complex,concentrate,constant,construct,consume,contact,content,contest,continue,contribute,controversy,convince,cooperation,corporate,council,critical,critique,cultural,curiosity,cycle,declaration,decline,definition,delay,democracy,demonstrate,deny,departure,depend,depression,deputy,desire,destroy,discipline,distribution,dominant,donation,draft,efficient,eliminate,employ,enable,encourage,enforce,engage,enormous,enterprise,entirely,establish,estimate,evaluate,examine,exception,executive,exhausted,exhibition,expedition,expose,extensive,external,factor,familiar,flexible,fluctuate,focus,functional,fundamental,genuine,global,govern,graduate,guarantee,habitat,harmony,hierarchy,highlight,individual,inevitable,infrastructure,inspection,intention,interaction,investigate,involvement,isolation,justice,latitude,launch,legislation,legitimate,liberty,logical,manifest,margin,mature,maximize,mechanism,migration,military,minimize,minority,mutual,negotiate,neutral,obligation,offense,opinion,opposition,overcome,penalty,physical,platform,precedent,predict,procedure,profession,prospect,protest,provision,radical,reform,regulation,reinforce,relevance,reliable,requirement,revenue,reward,scope,sector,segment,selection,sequence,shortage,significant,sophisticated,stereotype,stimulus,submission,sufficient,summit,surplus,sustainable,threshold,tolerance,triumph,ultimate,unique,utilize,variation,victim,voluntary";
  extraSeeds.split(',').forEach(w => localInsert(w.trim()));
})();

/* ═══════════════════════════════════════════════════════════════
   LOCAL RELATED SEARCH
   FIX: 3-tier approach — curated → same-category → prefix/fuzzy
═══════════════════════════════════════════════════════════════ */
const CURATED_RELATED = {
  java:       ["javascript","spring","kotlin","maven","backend","compiler","jvm","gradle"],
  python:     ["django","flask","numpy","pandas","pytorch","sklearn","scripting","backend"],
  react:      ["javascript","typescript","redux","vue","angular","frontend","component","render"],
  database:   ["sql","nosql","mongodb","redis","postgresql","query","schema","transaction"],
  machine:    ["learning","neural","model","training","dataset","inference","deeplearning","ai"],
  network:    ["socket","http","protocol","firewall","bandwidth","latency","tcp","proxy"],
  algorithm:  ["sorting","recursion","graph","hashmap","trie","heap","complexity","optimization"],
  search:     ["engine","trie","index","query","ranking","autocomplete","algorithm","prefix"],
  cloud:      ["kubernetes","docker","deploy","aws","azure","container","devops","server"],
  frontend:   ["html","css","javascript","react","typescript","component","render","browser"],
  backend:    ["server","api","database","java","python","node","microservice","rest"],
  ai:         ["neural","learning","model","llm","gpt","transformer","inference","dataset"],
  neural:     ["network","deep","learning","layer","activation","gradient","backprop","weights"],
  security:   ["encryption","authentication","oauth","ssl","hashing","cors","firewall","vulnerability"],
  apple:      ["fruit","mango","banana","orange","pear","cherry","avocado","grape"],
  quantum:    ["physics","computing","mechanics","particle","superposition","entanglement"],
  evolution:  ["biology","genetics","mutation","species","dna","ecosystem","adaptation"],
  grammar:    ["syntax","semantics","linguistics","noun","verb","adjective","morpheme","clause"],
  cancer:     ["tumor","therapy","chemotherapy","biopsy","oncology","radiation","immune"],
  virus:      ["bacteria","immune","vaccine","infection","pathogen","epidemic","antibiotic"],
  data:       ["database","analytics","bigdata","dataset","query","machine","learning"],
  web:        ["html","css","javascript","frontend","browser","server","api","http"],
  api:        ["rest","graphql","endpoint","request","response","server","authentication","json"],
  model:      ["training","dataset","inference","neural","learning","prediction","accuracy"],
  function:   ["method","parameter","callback","lambda","recursion","class","object","scope"],
  bacteria:   ["virus","infection","antibiotic","immune","pathogen","organism","cell"],
  atom:       ["molecule","electron","proton","neutron","nucleus","chemistry","particle"],
  grammar:    ["syntax","noun","verb","adjective","sentence","clause","linguistics"],
  sorting:    ["algorithm","merge","quick","bubble","heap","complexity","array","recursion"],
};

const PHRASE_MAP_LOCAL = {
  java:    ["java programming language","java spring boot","java data structures"],
  python:  ["python machine learning","python web development","python data science"],
  machine: ["machine learning algorithms","machine learning models","machine deep learning"],
  neural:  ["neural network architecture","neural network training"],
  search:  ["search engine optimization","search algorithms","search and sort"],
  cloud:   ["cloud computing services","cloud deployment strategies"],
  data:    ["data structures","data science pipeline","data visualization"],
  web:     ["web development","web application security","web performance"],
  apple:   ["apple juice recipe","apple fruit nutrition","apple varieties"],
  algo:    ["algorithm complexity","algorithm design patterns"],
  medical: ["medical diagnosis system","medical research methods"],
  deep:    ["deep learning models","deep neural networks","deep learning training"],
};

function getLocalPhrases(prefix) {
  if (PHRASE_MAP_LOCAL[prefix]) return PHRASE_MAP_LOCAL[prefix].slice(0, 3);
  for (const [k, v] of Object.entries(PHRASE_MAP_LOCAL)) {
    if (k.startsWith(prefix) || prefix.startsWith(k)) return v.slice(0, 3);
  }
  return [];
}

/** Edit distance for local fuzzy matching */
function editDist(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 99;
  const m = a.length, n = b.length;
  const dp = Array.from({length: m + 1}, (_, i) =>
    Array.from({length: n + 1}, (_, j) => i || j));
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = a[i-1] === b[j-1] ? dp[i-1][j-1]
        : 1 + Math.min(dp[i-1][j-1], dp[i-1][j], dp[i][j-1]);
  return dp[m][n];
}

/**
 * FIX: Local related search — 3-tier
 * Tier 1: curated map
 * Tier 2: same-category words (sorted by session frequency)
 * Tier 3: prefix overlap (words sharing ≥3 char prefix) + fuzzy
 */
function getLocalRelated(word) {
  const seen = new Set([word]);
  const result = [];

  // Tier 1: curated
  const curated = CURATED_RELATED[word] || [];
  for (const w of curated) {
    if (!seen.has(w) && (CAT_MAP[w] || localFreq[w] !== undefined)) {
      seen.add(w); result.push(w);
    }
  }

  // Tier 2: same category
  const cat = localCatOf(word);
  const catWords = Object.keys(CAT_MAP)
    .filter(w => CAT_MAP[w] === cat && !seen.has(w))
    .sort((a, b) => (localFreq[b] || 0) - (localFreq[a] || 0))
    .slice(0, 6);
  for (const w of catWords) { seen.add(w); result.push(w); }

  // Tier 3: prefix overlap (≥3 chars)
  if (result.length < 6 && word.length >= 3) {
    const pfx = word.slice(0, 3);
    const pfxMatches = localTrie.suggest(pfx, 15)
      .filter(w => w !== word && !seen.has(w));
    for (const w of pfxMatches.slice(0, 4)) { seen.add(w); result.push(w); }
  }

  // Tier 4: fuzzy (edit distance ≤ 2) for very small result sets
  if (result.length < 4) {
    const allW = localTrie.allWords(2000);
    for (const candidate of allW) {
      if (result.length >= 8) break;
      if (seen.has(candidate)) continue;
      if (editDist(word, candidate) <= 2) { seen.add(candidate); result.push(candidate); }
    }
  }

  return result.slice(0, 8).map(w => ({ word: w, category: localCatOf(w) }));
}

/**
 * FIX: Local autocomplete suggestions — deduplicated, category-filtered
 */
function getLocalSuggestions(prefix, limit = 20, catFilter = 'all') {
  prefix = prefix.toLowerCase().replace(/[^a-z]/g, '');
  if (!prefix) return [];

  // Fetch large pool from trie
  const candidates = localTrie.suggest(prefix, limit * 4);

  // FIX: apply category filter AFTER fetching pool (not before)
  const filtered = catFilter === 'all'
    ? candidates
    : candidates.filter(w => localCatOf(w) === catFilter);

  // FIX: deduplicate
  const deduped = [...new Set(filtered)];

  // Sort: session frequency desc → alpha
  deduped.sort((a, b) => {
    const fa = localFreq[a] || 0, fb = localFreq[b] || 0;
    return fa !== fb ? fb - fa : a.localeCompare(b);
  });

  return deduped.slice(0, limit).map(w => ({
    word: w,
    category: localCatOf(w),
    frequency: localFreq[w] || 0,
    avgTimeMs: 0,
  }));
}

/** Local spell hint */
function localSpellHint(q) {
  let best = '', dist = 3;
  const minLen = Math.max(1, q.length - 2), maxLen = q.length + 2;
  for (const w of Object.keys(CAT_MAP)) {
    if (w.length < minLen || w.length > maxLen) continue;
    const d = editDist(q, w);
    if (d < dist) { dist = d; best = w; }
  }
  return best;
}

/* ═══════════════════════════════════════════════════════════════
   STATE
═══════════════════════════════════════════════════════════════ */
let activeIndex    = -1;
let suggestions    = [];
let debounceTimer  = null;
let totalSearches  = +(localStorage.getItem('nx_total') || 0);
let searchStartMs  = 0;
let timerInterval  = null;
let activeCategory = 'all'; // FIX: declare before getSavedCategory() is called
let backendOnline  = true;

/* ═══════════════════════════════════════════════════════════════
   STORAGE  —  FIX: all storage helpers defined before use
═══════════════════════════════════════════════════════════════ */
const getHistory      = () => { try { return JSON.parse(localStorage.getItem('nx_hist') || '[]'); } catch { return []; } };
const saveHistory     = a  => localStorage.setItem('nx_hist', JSON.stringify(a));
// FIX: getSavedCategory defined here, before it's referenced at init
const getSavedCategory = () => localStorage.getItem('nx_cat') || 'all';
const saveCat          = c  => localStorage.setItem('nx_cat', c);

/* ═══════════════════════════════════════════════════════════════
   LOADING SCREEN
═══════════════════════════════════════════════════════════════ */
const LOADER_STEPS = [
  { pct: 20,  msg: 'Initializing neural index…' },
  { pct: 45,  msg: 'Loading Trie structure…' },
  { pct: 65,  msg: 'Connecting to search engine…' },
  { pct: 80,  msg: 'Building category maps…' },
  { pct: 95,  msg: 'Warming up autocomplete…' },
  { pct: 100, msg: 'Ready.' },
];

function runLoader() {
  let step = 0;
  const advance = () => {
    if (step >= LOADER_STEPS.length) { finishLoader(); return; }
    const { pct, msg } = LOADER_STEPS[step++];
    el.loaderBar.style.width = pct + '%';
    el.loaderStatus.textContent = msg;
    setTimeout(advance, step === LOADER_STEPS.length ? 400 : 280 + Math.random() * 160);
  };
  setTimeout(advance, 350);
}

function finishLoader() {
  setTimeout(() => {
    el.loaderScreen.classList.add('fade-out');
    document.body.classList.add('ready');
    el.topbar.classList.add('visible');
    el.mainPage.classList.add('visible');
    el.searchInput.focus();
    setTimeout(() => el.loaderScreen.remove(), 700);
  }, 400);
}

/* ═══════════════════════════════════════════════════════════════
   PARTICLE CANVAS
═══════════════════════════════════════════════════════════════ */
function initParticles() {
  const canvas = $('particleCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let W, H, particles = [];

  const resize = () => { W = canvas.width = window.innerWidth; H = canvas.height = window.innerHeight; };
  window.addEventListener('resize', resize);
  resize();

  const N = Math.min(55, Math.floor(W * H / 28000));
  for (let i = 0; i < N; i++) {
    particles.push({ x: Math.random()*W, y: Math.random()*H,
      vx: (Math.random()-0.5)*0.35, vy: (Math.random()-0.5)*0.35,
      r: 1.2 + Math.random()*2 });
  }

  const isDark = () => document.documentElement.getAttribute('data-theme') !== 'light';
  const draw = () => {
    ctx.clearRect(0, 0, W, H);
    const nc = isDark() ? 'rgba(79,158,255,0.55)' : 'rgba(37,99,235,0.3)';
    const lc = isDark() ? 'rgba(79,158,255,0.08)' : 'rgba(37,99,235,0.06)';
    for (let i = 0; i < particles.length; i++) {
      for (let j = i+1; j < particles.length; j++) {
        const dx = particles[i].x-particles[j].x, dy = particles[i].y-particles[j].y;
        const d = Math.sqrt(dx*dx+dy*dy);
        if (d < 160) {
          ctx.beginPath(); ctx.strokeStyle=lc; ctx.globalAlpha=1-d/160;
          ctx.lineWidth=0.6; ctx.moveTo(particles[i].x,particles[i].y);
          ctx.lineTo(particles[j].x,particles[j].y); ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
    particles.forEach(p => {
      ctx.beginPath(); ctx.fillStyle=nc; ctx.arc(p.x,p.y,p.r,0,Math.PI*2); ctx.fill();
      p.x+=p.vx; p.y+=p.vy;
      if (p.x<0||p.x>W) p.vx*=-1; if (p.y<0||p.y>H) p.vy*=-1;
    });
    requestAnimationFrame(draw);
  };
  draw();
}

/* ═══════════════════════════════════════════════════════════════
   THEME
═══════════════════════════════════════════════════════════════ */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  el.themeIcon.textContent = theme === 'dark' ? '🌙' : '☀️';
  localStorage.setItem('nx_theme', theme);
}
applyTheme(localStorage.getItem('nx_theme') || 'dark');
el.themeToggle.addEventListener('click', () => {
  applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
});

/* ═══════════════════════════════════════════════════════════════
   UTILS
═══════════════════════════════════════════════════════════════ */
const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

function hl(word, prefix) {
  const e = esc(word);
  if (prefix && e.toLowerCase().startsWith(prefix.toLowerCase()))
    return `<span class="hl">${e.slice(0, prefix.length)}</span>${e.slice(prefix.length)}`;
  return e;
}

const cap    = s => s ? s[0].toUpperCase() + s.slice(1) : '';
const fmtMs  = ms => (!ms || ms <= 0) ? '—' : ms < 1000 ? `${ms}ms` : `${(ms/1000).toFixed(1)}s`;
const debounce = (fn, ms) => (...args) => { clearTimeout(debounceTimer); debounceTimer = setTimeout(() => fn(...args), ms); };

/** FIX: Sanitize input — strip non-alpha before API/Trie queries */
const sanitizeQuery = q => (q || '').toLowerCase().trim().replace(/[^a-z]/g, '');

/* ═══════════════════════════════════════════════════════════════
   TIMER
═══════════════════════════════════════════════════════════════ */
function startTimer() {
  if (searchStartMs > 0) return;
  searchStartMs = Date.now();
  timerInterval = setInterval(() => {
    el.timeBadge.textContent = `${((Date.now() - searchStartMs) / 1000).toFixed(1)}s`;
    el.timeBadge.classList.add('show');
  }, 100);
}

function stopTimer() {
  clearInterval(timerInterval); timerInterval = null;
  const ms = searchStartMs > 0 ? Date.now() - searchStartMs : 0;
  searchStartMs = 0;
  el.timeBadge.classList.remove('show');
  return ms;
}

function resetTimer() {
  clearInterval(timerInterval); timerInterval = null;
  searchStartMs = 0;
  el.timeBadge.classList.remove('show');
}

function showTimingCard(word, ms) {
  if (ms <= 0) return;
  el.timingCard.style.display = 'flex';
  el.timingDetail.innerHTML = `Selected <strong>"${esc(word)}"</strong> in <strong style="color:var(--accent)">${ms}ms</strong>`;
  el.tcBar.style.width = Math.min(100, (ms / 3000) * 100) + '%';
}

/* ═══════════════════════════════════════════════════════════════
   GHOST AUTO-FILL
═══════════════════════════════════════════════════════════════ */
function updateGhost(typed) {
  if (!suggestions.length || !typed) { el.ghostText.textContent = ''; return; }
  const top = suggestions[0].word;
  el.ghostText.textContent = top.startsWith(typed.toLowerCase()) ? typed + top.slice(typed.length) : '';
}
const clearGhost = () => { el.ghostText.textContent = ''; };

/* ═══════════════════════════════════════════════════════════════
   CATEGORY FILTER
═══════════════════════════════════════════════════════════════ */
function buildCatPills(categories) {
  el.catFilter.innerHTML = '';
  const makePill = (label, cat, color, bg) => {
    const pill = document.createElement('button');
    pill.className = 'cat-pill' + (activeCategory === cat ? ' active' : '');
    if (color) { pill.style.setProperty('--pill-color', color); pill.style.setProperty('--pill-bg', bg); }
    pill.textContent = label;
    pill.addEventListener('click', () => setCatFilter(cat));
    return pill;
  };
  el.catFilter.appendChild(makePill('All', 'all', null, null));
  (categories || []).forEach(c => {
    const info = catInfo(c.name);
    el.catFilter.appendChild(makePill(`${info.icon} ${cap(c.name)} ${c.count}`, c.name, info.color, info.bg));
  });
}

function setCatFilter(cat) {
  activeCategory = cat;
  saveCat(cat);
  el.catFilter.querySelectorAll('.cat-pill').forEach(p => {
    p.classList.toggle('active',
      (cat === 'all' && p.textContent.trim().startsWith('All')) ||
      p.textContent.toLowerCase().includes(cat));
  });
  const val = sanitizeQuery(el.searchInput.value);
  if (val) debouncedSearch(val);
}

// Build initial pills from CAT config
(function buildInitialPills() {
  const counts = {};
  for (const w of Object.keys(CAT_MAP)) {
    const c = CAT_MAP[w];
    counts[c] = (counts[c] || 0) + 1;
  }
  buildCatPills(Object.entries(counts).map(([name, count]) => ({ name, count })));
})();

/* ═══════════════════════════════════════════════════════════════
   DROPDOWN RENDER
═══════════════════════════════════════════════════════════════ */
const openDrop  = () => { el.searchShell.classList.add('open'); el.dropPanel.classList.add('open'); };
const closeDrop = () => { el.searchShell.classList.remove('open'); el.dropPanel.classList.remove('open'); activeIndex = -1; clearGhost(); };

function renderDrop(items, phrases, prefix, spellHint = '', message = '') {
  // FIX: category filter applied here (after fetching full pool from backend/local)
  const filtered = activeCategory === 'all' ? items : items.filter(s => s.category === activeCategory);

  // FIX: deduplicate by word
  const seen = new Set();
  const deduped = filtered.filter(s => { if (seen.has(s.word)) return false; seen.add(s.word); return true; });

  suggestions = deduped;
  activeIndex = -1;
  el.dropPanel.innerHTML = '';

  if (!deduped.length && !phrases.length) {
    const hint = spellHint || localSpellHint(prefix);
    el.dropPanel.innerHTML = `
      <div class="drop-empty">
        <div class="drop-empty-icon">🔭</div>
        <div class="drop-empty-msg">No results for "<strong>${esc(prefix)}</strong>"</div>
        ${hint ? `<span class="drop-empty-sub">Did you mean <span class="spell-link" onclick="selectWord('${esc(hint)}')">${esc(hint)}</span>?</span>` : ''}
      </div>`;
    openDrop(); updateGhost('');
    return;
  }

  if (deduped.length > 0) {
    const hdr = document.createElement('div');
    hdr.className = 'drop-hdr';
    hdr.innerHTML = `<span>Suggestions for "${esc(prefix)}"</span><span class="drop-hdr-count">${deduped.length} result${deduped.length !== 1 ? 's' : ''}</span>`;
    el.dropPanel.appendChild(hdr);
  }

  deduped.forEach((item, i) => {
    const info = catInfo(item.category);
    const div  = document.createElement('div');
    div.className = 'drop-item';
    div.setAttribute('role', 'option');
    div.setAttribute('aria-selected', 'false');
    div.dataset.idx = i;
    div.style.animationDelay = `${i * 35}ms`;
    div.style.setProperty('--item-accent', info.color);
    div.style.setProperty('--item-bg', info.bg);
    div.innerHTML = `
      <span class="drop-rank">${i + 1}</span>
      <span class="drop-dot" style="background:${info.color};box-shadow:0 0 6px ${info.color}"></span>
      <span class="drop-word">${hl(item.word, prefix)}</span>
      <div class="drop-meta">
        <span class="drop-cat">${info.icon} ${esc(item.category)}</span>
        ${item.frequency > 0 ? `<span class="drop-freq">🔥 ${item.frequency}</span>` : ''}
        ${item.avgTimeMs > 0 ? `<span class="drop-freq" title="Avg time">⏱ ${fmtMs(item.avgTimeMs)}</span>` : ''}
        <span class="drop-tab">Tab</span>
      </div>`;
    div.addEventListener('mousedown', e => { e.preventDefault(); selectWord(item.word); });
    el.dropPanel.appendChild(div);
  });

  if (phrases && phrases.length > 0) {
    const phHdr = document.createElement('div');
    phHdr.className = 'drop-hdr';
    phHdr.textContent = 'Phrase Suggestions';
    el.dropPanel.appendChild(phHdr);
    phrases.forEach((phrase, i) => {
      const div = document.createElement('div');
      div.className = 'drop-phrase';
      div.style.animationDelay = `${(deduped.length + i) * 35}ms`;
      div.innerHTML = `<span class="drop-phrase-icon">💬</span><span class="drop-phrase-text">${esc(phrase)}</span>`;
      div.addEventListener('mousedown', e => {
        e.preventDefault();
        el.searchInput.value = phrase;
        el.clearBtn.style.display = 'flex';
        closeDrop(); clearGhost();
      });
      el.dropPanel.appendChild(div);
    });
  }

  openDrop();
  updateGhost(prefix);
}

function setActive(idx) {
  const items = el.dropPanel.querySelectorAll('.drop-item');
  items.forEach((item, i) => { const on = i === idx; item.classList.toggle('active', on); item.setAttribute('aria-selected', String(on)); });
  activeIndex = idx;
  if (idx >= 0 && suggestions[idx]) el.ghostText.textContent = suggestions[idx].word;
}

/* ═══════════════════════════════════════════════════════════════
   SEARCH — BACKEND + LOCAL FALLBACK
   FIX: always use local Trie as fallback; merge results cleanly
═══════════════════════════════════════════════════════════════ */
async function doSearch(rawPrefix) {
  const prefix = sanitizeQuery(rawPrefix);
  if (!prefix) { closeDrop(); return; }

  el.spinner.classList.add('show');

  // Always compute local suggestions as a baseline
  const localSuggs  = getLocalSuggestions(prefix, 20, activeCategory);
  const localPhrases = getLocalPhrases(prefix);

  if (backendOnline) {
    try {
      const res  = await fetch(`${API}/search?q=${encodeURIComponent(prefix)}`);
      const data = await res.json();
      if (data.status === 'success') {
        // FIX: merge backend + local, dedup, backend takes priority
        const backendWords = new Set((data.suggestions || []).map(s => s.word));
        const extraLocal   = localSuggs.filter(s => !backendWords.has(s.word));
        const merged       = [...(data.suggestions || []), ...extraLocal].slice(0, 8);
        const phrases      = [...new Set([...(data.phrases || []), ...localPhrases])].slice(0, 3);
        renderDrop(merged, phrases, prefix, data.spellHint || '', data.message || '');
        // Update status
        el.engineStatus.querySelector('.status-dot').style.background = '#34d399';
        el.engineStatus.querySelector('.status-text').textContent = 'Engine Online';
      } else {
        renderDrop(localSuggs, localPhrases, prefix, localSpellHint(prefix), data.message || '');
      }
    } catch {
      backendOnline = false;
      el.engineStatus.querySelector('.status-dot').style.background = '#ef4444';
      el.engineStatus.querySelector('.status-text').textContent = 'Local Mode';
      renderDrop(localSuggs, localPhrases, prefix, localSpellHint(prefix), '');
    }
  } else {
    // Pure local mode
    renderDrop(localSuggs, localPhrases, prefix, localSpellHint(prefix), '');
  }

  el.spinner.classList.remove('show');
}

/* ═══════════════════════════════════════════════════════════════
   API HELPERS
═══════════════════════════════════════════════════════════════ */
async function recordSearch(word, ms) {
  localFreq[word] = (localFreq[word] || 0) + 1;
  if (backendOnline) {
    try { await fetch(`${API}/record?q=${encodeURIComponent(word)}&ms=${ms}`, { method: 'POST' }); }
    catch { /* fire-and-forget */ }
  }
}

async function fetchTrending() {
  if (backendOnline) {
    try {
      const res  = await fetch(`${API}/trending?n=10`);
      const data = await res.json();
      renderTrending(data.trending || []);
      return;
    } catch { backendOnline = false; }
  }
  // Local trending fallback
  const local = Object.entries(localFreq)
    .filter(([,v]) => v > 0)
    .sort(([,a],[,b]) => b - a)
    .slice(0, 10)
    .map(([word, count]) => ({ word, category: localCatOf(word), count }));
  renderTrending(local);
}

async function fetchRelated(word) {
  word = sanitizeQuery(word);
  if (!word) return;
  if (backendOnline) {
    try {
      const res  = await fetch(`${API}/related?q=${encodeURIComponent(word)}`);
      const data = await res.json();
      if ((data.related || []).length > 0) {
        renderRelated(data.related, word);
        return;
      }
    } catch { backendOnline = false; }
  }
  // FIX: local 3-tier fallback
  renderRelated(getLocalRelated(word), word);
}

async function fetchCategories() {
  if (!backendOnline) return;
  try {
    const res  = await fetch(`${API}/categories`);
    const data = await res.json();
    buildCatPills(data.categories || []);
  } catch { /* keep initial pills */ }
}

async function fetchStats() {
  if (backendOnline) {
    try {
      const res  = await fetch(`${API}/stats`);
      const data = await res.json();
      renderAnalytics(data); return;
    } catch { backendOnline = false; }
  }
  renderAnalytics(null);
}

/* ═══════════════════════════════════════════════════════════════
   SELECT WORD
═══════════════════════════════════════════════════════════════ */
function selectWord(word) {
  if (!word) return;
  const ms = stopTimer();
  el.searchInput.value = cap(word);
  el.clearBtn.style.display = 'flex';
  closeDrop();
  showTimingCard(word, ms);
  recordSearch(word, ms);

  const hist = getHistory().filter(w => w !== word);
  hist.unshift(word);
  if (hist.length > MAX_HIST) hist.pop();
  saveHistory(hist);

  totalSearches++;
  localStorage.setItem('nx_total', totalSearches);

  renderHistory();
  fetchTrending();
  fetchRelated(word);
  fetchStats();
}
window.selectWord = selectWord;

/* ═══════════════════════════════════════════════════════════════
   RELATED RENDER
═══════════════════════════════════════════════════════════════ */
function renderRelated(items, forWord) {
  el.relatedChips.innerHTML = '';
  if (!items || !items.length) { el.relatedSection.style.display = 'none'; return; }

  el.relatedFor.textContent = `"${forWord}"`;
  el.relatedSection.style.display = 'block';

  items.forEach((item, i) => {
    const info = catInfo(item.category);
    const chip = document.createElement('button');
    chip.className = 'chip';
    chip.style.animationDelay = `${i * 30}ms`;
    chip.style.setProperty('--item-accent', info.color);
    chip.style.setProperty('--item-bg', info.bg);
    chip.innerHTML = `${info.icon} ${esc(item.word)}<span class="chip-cat-label">${esc(item.category)}</span>`;
    chip.addEventListener('click', () => {
      el.searchInput.value = cap(item.word);
      el.clearBtn.style.display = 'flex';
      el.searchInput.focus();
      startTimer();
      debouncedSearch(item.word);
    });
    el.relatedChips.appendChild(chip);
  });
}

/* ═══════════════════════════════════════════════════════════════
   HISTORY
═══════════════════════════════════════════════════════════════ */
function renderHistory() {
  const hist = getHistory();
  el.historyChips.innerHTML = '';
  el.historyEmpty.style.display = hist.length ? 'none' : 'block';
  hist.forEach((word, i) => {
    const chip = document.createElement('button');
    chip.className = 'chip';
    chip.style.animationDelay = `${i * 22}ms`;
    chip.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="11" height="11"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-4.29"/></svg> ${esc(word)}`;
    chip.addEventListener('click', () => {
      el.searchInput.value = cap(word);
      el.clearBtn.style.display = 'flex';
      el.searchInput.focus();
      startTimer();
      debouncedSearch(word);
    });
    el.historyChips.appendChild(chip);
  });
}

el.clearHistoryBtn.addEventListener('click', () => { saveHistory([]); renderHistory(); });

/* ═══════════════════════════════════════════════════════════════
   TRENDING
═══════════════════════════════════════════════════════════════ */
function renderTrending(items) {
  el.trendingChips.innerHTML = '';
  el.trendingEmpty.style.display = items.length ? 'none' : 'block';
  items.forEach((item, i) => {
    const info = catInfo(item.category);
    const chip = document.createElement('button');
    chip.className = 'chip';
    chip.style.animationDelay = `${i * 22}ms`;
    chip.style.setProperty('--item-accent', info.color);
    chip.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="11" height="11"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/></svg> ${esc(item.word)}<span class="chip-count">${item.count}</span><span class="chip-cat-label">${info.icon}</span>`;
    chip.addEventListener('click', () => {
      el.searchInput.value = cap(item.word);
      el.clearBtn.style.display = 'flex';
      el.searchInput.focus();
      startTimer();
      debouncedSearch(item.word);
    });
    el.trendingChips.appendChild(chip);
  });
}

/* ═══════════════════════════════════════════════════════════════
   ANALYTICS
═══════════════════════════════════════════════════════════════ */
function renderAnalytics(data) {
  const hist   = getHistory();
  const unique = new Set(hist).size;
  const cards  = [
    { val: data?.totalSearches  ?? totalSearches,    lbl: 'Total Searches', sub: 'All time' },
    { val: data?.uniqueSearched ?? unique,            lbl: 'Unique Words',   sub: 'Searched' },
    { val: data?.totalWords     ?? Object.keys(CAT_MAP).length + ' (local)', lbl: 'Word Index', sub: 'In Trie' },
    { val: fmtMs(data?.avgResponseMs),               lbl: 'Avg Select Time',sub: 'Per word' },
    { val: hist.length,                              lbl: 'Saved History',  sub: `Max ${MAX_HIST}` },
    { val: data?.topWord        ?? '—',              lbl: 'Top Word',       sub: 'Most searched' },
  ];
  el.analyticsGrid.innerHTML = cards.map((c, i) => `
    <div class="a-card" style="animation-delay:${i * 60}ms">
      <div class="a-val">${esc(String(c.val))}</div>
      <div class="a-lbl">${esc(c.lbl)}</div>
      <div class="a-sub">${esc(c.sub)}</div>
    </div>`).join('');
}

/* ═══════════════════════════════════════════════════════════════
   INPUT EVENTS
═══════════════════════════════════════════════════════════════ */
const debouncedSearch = debounce(doSearch, DEBOUNCE);

el.searchInput.addEventListener('input', () => {
  const val = el.searchInput.value;
  el.clearBtn.style.display = val.length ? 'flex' : 'none';
  if (val.length > 0) startTimer(); else { resetTimer(); clearGhost(); }
  const clean = sanitizeQuery(val);
  if (!clean) { closeDrop(); return; }
  debouncedSearch(clean);
});

el.searchInput.addEventListener('keydown', e => {
  const items = el.dropPanel.querySelectorAll('.drop-item');
  switch (e.key) {
    case 'ArrowDown': e.preventDefault(); setActive(Math.min(activeIndex + 1, items.length - 1)); break;
    case 'ArrowUp':   e.preventDefault(); setActive(Math.max(activeIndex - 1, 0)); break;
    case 'Tab':
      e.preventDefault();
      if (suggestions.length > 0) {
        el.searchInput.value = cap(suggestions[activeIndex >= 0 ? activeIndex : 0].word);
        clearGhost();
        el.clearBtn.style.display = 'flex';
        debouncedSearch(suggestions[activeIndex >= 0 ? activeIndex : 0].word);
      }
      break;
    case 'Enter':
      e.preventDefault();
      if (activeIndex >= 0 && suggestions[activeIndex]) selectWord(suggestions[activeIndex].word);
      else if (el.searchInput.value.trim()) selectWord(sanitizeQuery(el.searchInput.value));
      break;
    case 'Escape': closeDrop(); resetTimer(); el.searchInput.blur(); break;
  }
});

document.addEventListener('click', e => { if (!el.searchShell.contains(e.target)) closeDrop(); });
el.dropPanel.addEventListener('mousedown', e => e.preventDefault());

el.clearBtn.addEventListener('click', () => {
  el.searchInput.value = '';
  el.clearBtn.style.display = 'none';
  closeDrop(); resetTimer(); clearGhost();
  el.relatedSection.style.display = 'none';
  el.phraseSection.style.display = 'none';
  el.timingCard.style.display = 'none';
  el.searchInput.focus();
});

el.searchSubmit.addEventListener('click', () => {
  const val = sanitizeQuery(el.searchInput.value);
  if (val) {
    if (activeIndex >= 0 && suggestions[activeIndex]) selectWord(suggestions[activeIndex].word);
    else selectWord(val);
  }
});

/* ═══════════════════════════════════════════════════════════════
   VOICE SEARCH
═══════════════════════════════════════════════════════════════ */
el.voiceBtn.addEventListener('click', () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { alert('Voice search needs Chrome or Edge.'); return; }
  const r = new SR();
  r.lang = 'en-US'; r.interimResults = false; r.maxAlternatives = 1;
  el.voiceBtn.classList.add('listening');
  r.start();
  r.onresult = e => {
    const spoken = sanitizeQuery(e.results[0][0].transcript);
    el.searchInput.value = cap(spoken);
    el.clearBtn.style.display = 'flex';
    startTimer();
    debouncedSearch(spoken);
  };
  r.onend = () => el.voiceBtn.classList.remove('listening');
  r.onerror = r.onend;
});

/* ═══════════════════════════════════════════════════════════════
   TABS
═══════════════════════════════════════════════════════════════ */
function setTab(activeBtn, activePanel, others) {
  activeBtn.classList.add('active');
  activePanel.classList.remove('hidden');
  others.forEach(([btn, panel]) => { btn.classList.remove('active'); panel.classList.add('hidden'); });
}

el.tabHistory.addEventListener('click',  () => setTab(el.tabHistory,  el.historyPanel,  [[el.tabTrending, el.trendingPanel],[el.tabStats, el.statsPanel]]));
el.tabTrending.addEventListener('click', () => { setTab(el.tabTrending, el.trendingPanel, [[el.tabHistory, el.historyPanel],[el.tabStats, el.statsPanel]]); fetchTrending(); });
el.tabStats.addEventListener('click',    () => { setTab(el.tabStats,    el.statsPanel,    [[el.tabHistory, el.historyPanel],[el.tabTrending, el.trendingPanel]]); fetchStats(); });

/* ═══════════════════════════════════════════════════════════════
   INIT  —  FIX: activeCategory set before any rendering
═══════════════════════════════════════════════════════════════ */
activeCategory = getSavedCategory(); // FIX: now safe — getSavedCategory defined above

runLoader();
initParticles();
renderHistory();
renderAnalytics(null);
fetchTrending();
fetchCategories();