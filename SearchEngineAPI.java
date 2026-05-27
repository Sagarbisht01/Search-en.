import com.sun.net.httpserver.*;
import java.io.*;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.stream.Collectors;

// ════════════════════════════════════════════════════════════════
//  TrieNode
// ════════════════════════════════════════════════════════════════
class TrieNode {
    TrieNode[] children = new TrieNode[26];
    boolean isEnd = false;
}

// ════════════════════════════════════════════════════════════════
//  Trie — prefix tree with efficient DFS traversal
// ════════════════════════════════════════════════════════════════
class Trie {
    final TrieNode root = new TrieNode();

    void insert(String word) {
        TrieNode node = root;
        for (char c : word.toCharArray()) {
            int i = c - 'a';
            if (i < 0 || i >= 26) continue; // FIX: skip non-alpha chars safely
            if (node.children[i] == null) node.children[i] = new TrieNode();
            node = node.children[i];
        }
        node.isEnd = true;
    }

    TrieNode searchPrefix(String prefix) {
        TrieNode node = root;
        for (char c : prefix.toCharArray()) {
            int i = c - 'a';
            if (i < 0 || i >= 26) return null;
            if (node.children[i] == null) return null;
            node = node.children[i];
        }
        return node;
    }

    /** DFS with StringBuilder for O(n) word collection */
    void dfs(TrieNode node, StringBuilder sb, List<String> out, int limit) {
        if (out.size() >= limit || node == null) return;
        if (node.isEnd) out.add(sb.toString());
        for (int i = 0; i < 26 && out.size() < limit; i++) {
            if (node.children[i] != null) {
                sb.append((char)(i + 'a'));
                dfs(node.children[i], sb, out, limit);
                sb.deleteCharAt(sb.length() - 1);
            }
        }
    }

    List<String> suggest(String prefix, int limit) {
        List<String> out = new ArrayList<>();
        TrieNode node = searchPrefix(prefix);
        if (node != null) dfs(node, new StringBuilder(prefix), out, limit);
        return out;
    }

    /** Collect ALL words in the trie — used for related-word search */
    List<String> allWords(int limit) {
        List<String> out = new ArrayList<>();
        dfs(root, new StringBuilder(), out, limit);
        return out;
    }
}

// ════════════════════════════════════════════════════════════════
//  SearchRecord — stores per-word metadata for persistence
// ════════════════════════════════════════════════════════════════
class SearchRecord {
    String word;
    String category;
    int    frequency;
    long   lastSearchedAt;
    long   totalTimeSpentMs;
    int    searchCount;

    SearchRecord(String word, String category) {
        this.word             = word;
        this.category         = category;
        this.frequency        = 0;
        this.lastSearchedAt   = 0;
        this.totalTimeSpentMs = 0;
        this.searchCount      = 0;
    }

    long avgTimeMs() {
        return searchCount == 0 ? 0 : totalTimeSpentMs / searchCount;
    }

    String toCsv() {
        return word + "," + category + "," + frequency + ","
             + lastSearchedAt + "," + totalTimeSpentMs + "," + searchCount;
    }

    static SearchRecord fromCsv(String line) {
        String[] p = line.split(",", 6);
        if (p.length < 6) return null;
        try {
            SearchRecord r = new SearchRecord(p[0], p[1]);
            r.frequency        = Integer.parseInt(p[2]);
            r.lastSearchedAt   = Long.parseLong(p[3]);
            r.totalTimeSpentMs = Long.parseLong(p[4]);
            r.searchCount      = Integer.parseInt(p[5]);
            return r;
        } catch (NumberFormatException e) {
            return null;
        }
    }
}

// ════════════════════════════════════════════════════════════════
//  SearchEngineAPI — SYNAPSE Intelligent Search  (port 8080)
//
//  Endpoints:
//    GET  /search?q=<prefix>               → suggestions + category + related
//    POST /record?q=<word>&ms=<timeMs>     → boost frequency + persist
//    GET  /trending?n=8                    → top-N by frequency
//    GET  /related?q=<word>                → related word list
//    GET  /categories                      → all category names
//    GET  /stats                           → global engine statistics
//    GET  /autocomplete?q=<prefix>&n=10   → raw autocomplete (no filtering)
// ════════════════════════════════════════════════════════════════
public class SearchEngineAPI {

    static final Trie trie = new Trie();
    static final Map<String, SearchRecord> records = new LinkedHashMap<>();
    static final String PERSIST_FILE = "synapse_data.csv";

    // ── Category definitions ──────────────────────────────────────────
    static final Map<String, String> CATEGORY_MAP = new LinkedHashMap<>();
    static {
        String[][] cats = {
            {"tech",
                "algorithm,application,array,artificial,backend,binary,blockchain,browser," +
                "cache,cloud,cluster,code,compiler,component,container,cpu,database,debug," +
                "deploy,desktop,docker,dom,download,dynamic,edge,engine,error,event,firewall," +
                "framework,frontend,function,gateway,graph,graphql,hashmap,heap,html,http," +
                "index,interface,internet,java,javascript,json,kernel,keyboard,kubernetes," +
                "lambda,library,linux,localhost,loop,machine,memory,microservice,module," +
                "network,node,object,optimization,output,package,pixel,pointer,process," +
                "python,query,queue,react,recursion,redis,render,request,response,runtime," +
                "search,server,socket,software,spring,stack,string,struct,system,terminal," +
                "thread,token,trie,typescript,ubuntu,upload,variable,version,virtual,web," +
                "widget,window,workflow,xml,yaml,api,devops,agile,scrum,git,cicd,testing," +
                "debugging,logging,monitoring,security,authentication,authorization,oauth," +
                "encryption,hashing,ssl,cors,rest,graphql,websocket,grpc,kafka,rabbitmq," +
                "elasticsearch,hadoop,spark,tensorflow,pytorch,numpy,pandas,sklearn," +
                "codebase,compilation,concurrency,configuration,constructor,controller," +
                "daemon,dependency,deployment,descriptor,destructor,directive,endpoint," +
                "exception,execution,expression,extension,handler,instance,iterator," +
                "latency,lifecycle,middleware,namespace,operator,parameter,payload," +
                "pipeline,plugin,protocol,refactoring,repository,scheduler,session," +
                "singleton,specification,statement,subsystem,template,throughput,timeout," +
                "transaction,fullstack,frontend,backend,bootstrap,tailwind,responsive," +
                "loadbalancing,containerization,virtualization,penetration,cyberattack," +
                "machinelearning,deeplearning,neuralnetwork,classification,regression," +
                "analytics,bigdata,datamining,blockchain,serverless,lowcode,chatbot," +
                "microservices,edgecomputing,quantumcomputing,virtualassistant,automation",
                "neural,learning,model,training,dataset,inference,prediction,classification," +
                "regression,clustering,embedding,transformer,attention,convolution,backprop," +
                "gradient,optimizer,epoch,batch,overfitting,underfitting,bias,variance," +
                "precision,recall,accuracy,loss,activation,dropout,normalization,tokenizer," +
                "llm,gpt,bert,diffusion,generative,reinforcement,supervised,unsupervised," +
                "autonomous,chatbot,nlp,vision,recognition,detection,segmentation"},
            {"science",
                "atom,biology,chemistry,dna,ecology,electron,energy,entropy,evolution," +
                "force,gene,gravity,laser,mass,molecule,neutron,nucleus,orbit,osmosis," +
                "photon,plasma,proton,quantum,radiation,spectrum,thermal,velocity,wavelength," +
                "acceleration,astronomy,biochemistry,catalyst,celsius,chromosome,combustion," +
                "compound,conductor,current,density,diffusion,element,equation,experiment," +
                "fahrenheit,fossil,friction,fusion,hypothesis,ion,isotope,kinetic,laboratory," +
                "magnetism,microscope,mutation,neuron,periodic,photosynthesis,physics," +
                "potential,pressure,protein,reaction,relativity,telescope,thermodynamics," +
                "ultraviolet,vibration,voltage,xenon,subatomic,supernova,stellar,sediment," +
                "seismic,ecosystem,biodiversity,biomass,particle,crystalline,convection," +
                "electrolysis,electromagnetic,evaporate,fermentation,fertilization,fission," +
                "frequency,gravitational,illuminate,inertia,infrared,interference,ionize," +
                "prokaryote,radioactive,reproduction,resistance,resonance,respiration," +
                "solvent,symbiosis,viscosity,cytoplasm,dissect,dissolve,electrode,enzyme," +
                "erosion,excretion,expansion,genome,glacier,habitat,hemisphere,humidity"},
            {"medical",
                "abdomen,allergy,anatomy,antibiotic,antigen,artery,bacteria,biopsy," +
                "bloodstream,bone,cancer,cardiac,cardiovascular,cell,chemotherapy,chromosome," +
                "clinic,collagen,colon,coma,cortex,cranial,diagnosis,dialysis,disorder," +
                "dosage,embryo,endocrine,epidemic,estrogen,fatigue,fracture,gland,glucose," +
                "hemorrhage,hormone,immune,immunology,infection,inflammation,insulin," +
                "intestine,kidney,ligament,liver,lymph,membrane,metabolism,nerve,neurology," +
                "obesity,oncology,organ,orthopedic,oxygen,pancreas,parasite,pathogen," +
                "pediatric,pelvis,pharmaceutical,plasma,platelet,pneumonia,prescription," +
                "protein,psychiatry,pulse,radiation,receptor,rehabilitation,respiratory," +
                "retina,skeleton,spinal,stem,symptom,syndrome,tendon,therapy,tissue,toxin," +
                "trauma,tumor,urology,vaccine,vascular,vertebra,virus,vitamin"},
            {"language",
                "adjective,adverb,clause,conjunction,grammar,homonym,idiom,linguistics," +
                "morpheme,noun,paragraph,phoneme,predicate,pronoun,semantics,sentence," +
                "syllable,synonym,tense,verb,vocabulary,antonym,apostrophe,comma,compound," +
                "contraction,diction,etymology,figurative,hyphen,infinitive,jargon,literal," +
                "metaphor,narrative,onomatopoeia,oxymoron,paraphrase,participle,prefix," +
                "rhetoric,simile,suffix,syntax,transcript"},
            {"general",
                "ability,absence,action,activity,advice,age,amount,approach,aspect,attempt," +
                "attitude,authority,average,balance,basis,behavior,benefit,budget,cause," +
                "challenge,character,choice,citizen,climate,collection,community,competition," +
                "concept,conflict,consequence,conversation,couple,culture,decision,definition," +
                "description,development,discussion,distance,diversity,document,economy," +
                "edition,election,emergency,emotion,environment,evidence,experience," +
                "explanation,expression,failure,fantasy,foundation,freedom,generation," +
                "guidance,happiness,heritage,horizon,humanity,identity,imagination," +
                "independence,industry,initiative,integrity,intelligence,knowledge," +
                "leadership,lifestyle,location,loyalty,majority,memory,mission,momentum," +
                "motivation,mystery,observation,opportunity,organization,outcome,passion," +
                "perspective,philosophy,population,poverty,priority,privilege,problem," +
                "progress,purpose,quality,reality,recognition,recovery,relationship," +
                "religion,reputation,responsibility,revolution,routine,scenario,solution," +
                "stability,status,strategy,structure,survival,symbol,tension,tradition," +
                "transition,trend,understanding,universe,venture,vision,vulnerability," +
                "weakness,welfare,audio,bloom,bug,chrome,cursor,event,google,github," +
                "innovation,pattern,practice,standard,protocol"+
             "apple,banana,cherry,date,elderberry,fig,grape,kiwi,lemon,lime,mango," +
                "melon,orange,papaya,peach,pear,pineapple,plum,pomegranate,raspberry," +
                "strawberry,watermelon,apricot,avocado,blackberry,blueberry,cantaloupe," +
                "coconut,cranberry,dragonfruit,durian,guava,jackfruit,lychee,mulberry," +
                "nectarine,passionfruit,persimmon,starfruit,tangerine,pomelo"}
        };
        for (String[] entry : cats) {
            String cat = entry[0];
            for (String w : entry[1].split(",")) {
                CATEGORY_MAP.put(w.trim(), cat);
            }
        }
    }

    // ── Related-search map ────────────────────────────────────────────
    static final Map<String, String[]> RELATED_MAP = new HashMap<>();
    static {
        Object[][] rels = {
            {"java",         new String[]{"javascript","jvm","spring","kotlin","maven","gradle","backend","compiler"}},
            {"python",       new String[]{"django","flask","numpy","pandas","pytorch","sklearn","scripting","backend"}},
            {"react",        new String[]{"javascript","typescript","redux","nextjs","vue","angular","frontend","component"}},
            {"database",     new String[]{"sql","nosql","mongodb","redis","postgresql","mysql","query","schema"}},
            {"machine",      new String[]{"learning","neural","model","training","dataset","inference","deeplearning"}},
            {"network",      new String[]{"socket","http","protocol","tcp","firewall","proxy","bandwidth","latency"}},
            {"algorithm",    new String[]{"sorting","recursion","graph","hashmap","trie","heap","complexity","optimization"}},
            {"search",       new String[]{"engine","trie","index","query","ranking","autocomplete","algorithm"}},
            {"cloud",        new String[]{"kubernetes","docker","server","deploy","aws","azure","container","devops"}},
            {"frontend",     new String[]{"html","css","javascript","react","typescript","webpack","component","render"}},
            {"backend",      new String[]{"server","api","database","java","python","node","microservice","rest"}},
            {"ai",           new String[]{"neural","learning","model","llm","gpt","transformer","inference","dataset"}},
            {"neural",       new String[]{"network","deep","learning","layer","activation","weights","backprop","gradient"}},
            {"security",     new String[]{"encryption","authentication","oauth","ssl","hashing","cors","firewall","vulnerability"}},
            {"apple",        new String[]{"fruit","mango","banana","orange","pear","cherry","avocado","grape"}},
            {"quantum",      new String[]{"physics","computing","mechanics","entanglement","superposition","particle"}},
            {"evolution",    new String[]{"biology","genetics","darwin","mutation","species","dna","ecosystem"}},
            {"grammar",      new String[]{"syntax","semantics","linguistics","noun","verb","adjective","morpheme"}},
            {"cancer",       new String[]{"tumor","therapy","chemotherapy","biopsy","oncology","radiation","immune"}},
            {"virus",        new String[]{"bacteria","immune","vaccine","infection","pathogen","epidemic","antibiotic"}},
            {"data",         new String[]{"database","analytics","bigdata","machine","learning","dataset","query"}},
            {"web",          new String[]{"html","css","javascript","frontend","browser","server","api","http"}},
            {"api",          new String[]{"rest","graphql","endpoint","request","response","server","authentication"}},
            {"model",        new String[]{"training","dataset","inference","neural","learning","prediction","accuracy"}},
            {"function",     new String[]{"method","parameter","return","callback","lambda","recursion","class"}},
        };
        for (Object[] r : rels) {
            RELATED_MAP.put((String) r[0], (String[]) r[1]);
        }
    }

    // ── Phrase completions (multi-word suggestions) ───────────────────
    static final Map<String, String[]> PHRASE_MAP = new HashMap<>();
    static {
        Object[][] phrases = {
            {"java",    new String[]{"java programming language","java spring boot","java data structures"}},
            {"python",  new String[]{"python machine learning","python web development","python data science"}},
            {"machine", new String[]{"machine learning algorithms","machine learning models","machine deep learning"}},
            {"neural",  new String[]{"neural network architecture","neural network training"}},
            {"search",  new String[]{"search engine optimization","search algorithms","search and sort"}},
            {"cloud",   new String[]{"cloud computing services","cloud deployment strategies"}},
            {"data",    new String[]{"data structures","data science pipeline","data visualization"}},
            {"web",     new String[]{"web development","web application security","web performance"}},
            {"apple",   new String[]{"apple juice recipe","apple fruit nutrition","apple varieties"}},
            {"algo",    new String[]{"algorithm complexity","algorithm design patterns"}},
            {"medical", new String[]{"medical diagnosis system","medical research methods"}},
            {"deep",    new String[]{"deep learning models","deep neural networks","deep learning training"}},
        };
        for (Object[] p : phrases) {
            PHRASE_MAP.put((String) p[0], (String[]) p[1]);
        }
    }

    // ── Built-in seed words ───────────────────────────────────────────
    static final String[] SEED_WORDS = (
        "algorithm,api,application,apple,array,artificial,audio," +
        "backend,banana,binary,blockchain,bloom,browser,bug," +
        "cache,chrome,cloud,cluster,code,compiler,component," +
        "container,cpu,cursor,database,debug,deploy,desktop," +
        "devops,docker,dom,download,dynamic,edge,engine,error," +
        "event,firewall,framework,frontend,function,gateway," +
        "github,google,graph,graphql,hashmap,heap,html,http," +
        "index,inference,interface,internet,java,javascript," +
        "json,kernel,keyboard,kubernetes,lambda,learning,library," +
        "linux,localhost,loop,machine,memory,microservice,model," +
        "module,network,neural,node,object,optimization,output," +
        "package,pixel,pointer,process,python,query,queue,react," +
        "recursion,redis,render,request,response,runtime,search," +
        "security,server,socket,software,spring,stack,string," +
        "struct,system,terminal,thread,token,training,transformer," +
        "trie,typescript,ubuntu,upload,variable,version,virtual," +
        "web,widget,window,workflow,xml,yaml"
    ).split(",");

    // ════════════════════════════════════════════════════════════════
    //  main
    // ════════════════════════════════════════════════════════════════
    public static void main(String[] args) throws Exception {
        loadPersistence();

        File wordsFile = new File("words.txt");
        int loadedCount = 0;
        if (wordsFile.exists()) {
            try (BufferedReader br = new BufferedReader(
                    new InputStreamReader(new FileInputStream(wordsFile), StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) {
                    // FIX: sanitize each line — strip non-alpha, handle compound words
                    String raw = line.trim().toLowerCase();
                    if (raw.isEmpty()) continue;

                    // Remove parenthetical suffixes like "(internet of things)"
                    raw = raw.replaceAll("\\(.*?\\)", "").trim();

                    // Split on any non-alpha character and insert each valid token
                    String[] tokens = raw.split("[^a-z]+");
                    for (String token : tokens) {
                        if (token.length() >= 2) { // skip single chars
                            insertWord(token);
                            loadedCount++;
                        }
                    }
                }
            }
            System.out.println("[INFO] Loaded " + loadedCount + " tokens from words.txt");
        } else {
            System.out.println("[WARN] words.txt not found — using seed words.");
        }

        // Always load seed words (they act as baseline guarantee)
        for (String w : SEED_WORDS) insertWord(w.trim());
        System.out.println("[INFO] Seed words loaded. Total index size: " + records.size());

        HttpServer server = HttpServer.create(new InetSocketAddress(8080), 0);
        server.createContext("/search",       SearchEngineAPI::handleSearch);
        server.createContext("/record",       SearchEngineAPI::handleRecord);
        server.createContext("/trending",     SearchEngineAPI::handleTrending);
        server.createContext("/related",      SearchEngineAPI::handleRelated);
        server.createContext("/categories",   SearchEngineAPI::handleCategories);
        server.createContext("/stats",        SearchEngineAPI::handleStats);
        server.createContext("/autocomplete", SearchEngineAPI::handleAutocomplete);
        server.setExecutor(null);
        server.start();
        System.out.println("✅  SYNAPSE Search API → http://localhost:8080");
        System.out.println("    Endpoints: /search  /record  /trending  /related  /categories  /stats  /autocomplete");
    }

    static void insertWord(String w) {
        // FIX: normalize and validate before inserting
        if (w == null) return;
        w = w.trim().toLowerCase();
        if (w.isEmpty() || w.length() < 2) return;
        // Only insert if purely alphabetic after normalization
        if (!w.matches("[a-z]+")) return;
        trie.insert(w);
        records.putIfAbsent(w, new SearchRecord(w, categoryOf(w)));
    }

    static String categoryOf(String w) {
        return CATEGORY_MAP.getOrDefault(w, "general");
    }

    // ════════════════════════════════════════════════════════════════
    //  PERSISTENCE
    // ════════════════════════════════════════════════════════════════
    static void loadPersistence() {
        File f = new File(PERSIST_FILE);
        if (!f.exists()) return;
        try (BufferedReader br = new BufferedReader(new FileReader(f))) {
            String line;
            while ((line = br.readLine()) != null) {
                SearchRecord r = SearchRecord.fromCsv(line.trim());
                if (r != null) records.put(r.word, r);
            }
            System.out.println("[INFO] Loaded persistent data from " + PERSIST_FILE);
        } catch (Exception e) {
            System.err.println("[WARN] Could not read " + PERSIST_FILE + ": " + e.getMessage());
        }
    }

    static synchronized void savePersistence() {
        try (PrintWriter pw = new PrintWriter(new FileWriter(PERSIST_FILE, false))) {
            for (SearchRecord r : records.values()) pw.println(r.toCsv());
        } catch (Exception e) {
            System.err.println("[WARN] Could not write " + PERSIST_FILE + ": " + e.getMessage());
        }
    }

    // ════════════════════════════════════════════════════════════════
    //  ENDPOINT: GET /search?q=<prefix>
    // ════════════════════════════════════════════════════════════════
    static void handleSearch(HttpExchange ex) throws IOException {
        addCors(ex);
        if (isOptions(ex)) return;

        String prefix = getParam(ex, "q");
        if (prefix == null || prefix.isBlank()) {
            sendJson(ex, 400, buildError("Empty query."));
            return;
        }
        // FIX: normalize input — strip non-alpha, take first token
        prefix = prefix.toLowerCase().trim().replaceAll("[^a-z]", "");
        if (prefix.isEmpty()) {
            sendJson(ex, 400, buildError("Only alphabetic characters supported."));
            return;
        }

        List<String> candidates = trie.suggest(prefix, 80); // FIX: fetch more before filtering

        // Sort: frequency desc → alpha
        candidates.sort((a, b) -> {
            int fa = records.getOrDefault(a, new SearchRecord(a, "")).frequency;
            int fb = records.getOrDefault(b, new SearchRecord(b, "")).frequency;
            return fa != fb ? Integer.compare(fb, fa) : a.compareTo(b);
        });

        // FIX: deduplicate before limiting
        List<String> seen = new ArrayList<>();
        Set<String> seenSet = new LinkedHashSet<>();
        for (String c : candidates) {
            if (seenSet.add(c)) seen.add(c);
        }

        List<String> top5 = seen.stream().limit(5).collect(Collectors.toList());
        String spellHint = top5.isEmpty() ? findClosestWord(prefix) : "";

        // Build phrase suggestions
        StringBuilder phrases = new StringBuilder("[");
        String[] phraseList = PHRASE_MAP.getOrDefault(prefix, new String[]{});
        if (phraseList.length == 0) {
            final String pf = prefix;
            phraseList = PHRASE_MAP.entrySet().stream()
                .filter(e -> e.getKey().startsWith(pf) || pf.startsWith(e.getKey()))
                .flatMap(e -> Arrays.stream(e.getValue()))
                .limit(3).toArray(String[]::new);
        }
        for (int i = 0; i < phraseList.length && i < 3; i++) {
            if (i > 0) phrases.append(",");
            phrases.append(jsonStr(phraseList[i]));
        }
        phrases.append("]");

        // Build suggestion objects
        StringBuilder suggs = new StringBuilder("[");
        for (int i = 0; i < top5.size(); i++) {
            if (i > 0) suggs.append(",");
            String w = top5.get(i);
            SearchRecord r = records.getOrDefault(w, new SearchRecord(w, categoryOf(w)));
            suggs.append("{")
                 .append("\"word\":").append(jsonStr(w)).append(",")
                 .append("\"category\":").append(jsonStr(r.category)).append(",")
                 .append("\"frequency\":").append(r.frequency).append(",")
                 .append("\"avgTimeMs\":").append(r.avgTimeMs())
                 .append("}");
        }
        suggs.append("]");

        String json = "{"
            + "\"status\":\"success\","
            + "\"prefix\":" + jsonStr(prefix) + ","
            + "\"suggestions\":" + suggs + ","
            + "\"phrases\":" + phrases + ","
            + "\"spellHint\":" + jsonStr(spellHint) + ","
            + "\"message\":" + jsonStr(top5.isEmpty() ? "No results found." : "")
            + "}";
        sendJson(ex, 200, json);
    }

    // ════════════════════════════════════════════════════════════════
    //  ENDPOINT: GET /autocomplete?q=<prefix>&n=10
    // ════════════════════════════════════════════════════════════════
    static void handleAutocomplete(HttpExchange ex) throws IOException {
        addCors(ex);
        if (isOptions(ex)) return;

        String prefix = getParam(ex, "q");
        int n = 10;
        try { String p = getParam(ex, "n"); if (p != null) n = Integer.parseInt(p); }
        catch (Exception ignored) {}

        if (prefix == null || prefix.isBlank()) {
            sendJson(ex, 400, buildError("Empty query."));
            return;
        }
        // FIX: normalize input
        prefix = prefix.toLowerCase().trim().replaceAll("[^a-z]", "");
        if (prefix.isEmpty()) {
            sendJson(ex, 400, buildError("Only alphabetic characters supported."));
            return;
        }

        List<String> candidates = trie.suggest(prefix, n * 3); // fetch extra for dedup
        // Deduplicate
        List<String> deduped = new ArrayList<>(new LinkedHashSet<>(candidates));
        deduped.sort((a, b) -> {
            int fa = records.getOrDefault(a, new SearchRecord(a,"")).frequency;
            int fb = records.getOrDefault(b, new SearchRecord(b,"")).frequency;
            return fa != fb ? Integer.compare(fb, fa) : a.compareTo(b);
        });

        StringBuilder arr = new StringBuilder("[");
        int limit = Math.min(n, deduped.size());
        for (int i = 0; i < limit; i++) {
            if (i > 0) arr.append(",");
            arr.append(jsonStr(deduped.get(i)));
        }
        arr.append("]");

        sendJson(ex, 200, "{\"status\":\"success\",\"completions\":" + arr + "}");
    }

    // ════════════════════════════════════════════════════════════════
    //  ENDPOINT: POST /record?q=<word>&ms=<typingTimeMs>
    // ════════════════════════════════════════════════════════════════
    static void handleRecord(HttpExchange ex) throws IOException {
        addCors(ex);
        if (isOptions(ex)) return;

        String word  = getParam(ex, "q");
        String msStr = getParam(ex, "ms");

        if (word == null || word.isBlank()) {
            sendJson(ex, 400, buildError("No word provided."));
            return;
        }
        // FIX: normalize
        word = word.toLowerCase().trim().replaceAll("[^a-z]", "");
        if (word.isEmpty()) {
            sendJson(ex, 400, buildError("Invalid word."));
            return;
        }

        long ms = 0;
        try {
            if (msStr != null) ms = Long.parseLong(msStr);
        } catch (Exception ignored) {}

        SearchRecord r = records.computeIfAbsent(word, w -> new SearchRecord(w, categoryOf(w)));
        r.frequency++;
        r.lastSearchedAt   = System.currentTimeMillis();
        r.totalTimeSpentMs += Math.min(ms, 60_000);
        r.searchCount++;
        trie.insert(word);
        savePersistence();

        String json = "{\"status\":\"ok\","
            + "\"word\":"      + jsonStr(word)       + ","
            + "\"category\":"  + jsonStr(r.category) + ","
            + "\"frequency\":" + r.frequency         + ","
            + "\"avgTimeMs\":" + r.avgTimeMs()
            + "}";
        sendJson(ex, 200, json);
    }

    // ════════════════════════════════════════════════════════════════
    //  ENDPOINT: GET /trending?n=8
    // ════════════════════════════════════════════════════════════════
    static void handleTrending(HttpExchange ex) throws IOException {
        addCors(ex);
        if (isOptions(ex)) return;

        int n = 8;
        try {
            String p = getParam(ex, "n");
            if (p != null) n = Integer.parseInt(p);
        } catch (Exception ignored) {}

        List<SearchRecord> top = records.values().stream()
            .filter(r -> r.frequency > 0)
            .sorted((a, b) -> Integer.compare(b.frequency, a.frequency))
            .limit(n)
            .collect(Collectors.toList());

        StringBuilder arr = new StringBuilder("[");
        for (int i = 0; i < top.size(); i++) {
            if (i > 0) arr.append(",");
            SearchRecord r = top.get(i);
            arr.append("{")
               .append("\"word\":").append(jsonStr(r.word)).append(",")
               .append("\"category\":").append(jsonStr(r.category)).append(",")
               .append("\"count\":").append(r.frequency).append(",")
               .append("\"avgTimeMs\":").append(r.avgTimeMs())
               .append("}");
        }
        arr.append("]");

        sendJson(ex, 200, "{\"status\":\"success\",\"trending\":" + arr + "}");
    }

    // ════════════════════════════════════════════════════════════════
    //  ENDPOINT: GET /related?q=<word>
    //  FIX: 3-tier related search — curated → same-category → prefix/fuzzy
    // ════════════════════════════════════════════════════════════════
    static void handleRelated(HttpExchange ex) throws IOException {
        addCors(ex);
        if (isOptions(ex)) return;

        String word = getParam(ex, "q");
        if (word == null || word.isBlank()) {
            sendJson(ex, 400, buildError("No word provided."));
            return;
        }
        // FIX: normalize
        word = word.toLowerCase().trim().replaceAll("[^a-z]", "");
        if (word.isEmpty()) {
            sendJson(ex, 400, buildError("Invalid word."));
            return;
        }

        Set<String> related = new LinkedHashSet<>();
        final String finalWord = word;

        // Tier 1: Curated related words from RELATED_MAP
        String[] curated = RELATED_MAP.get(word);
        if (curated != null) {
            for (String w : curated) {
                if (records.containsKey(w)) related.add(w); // only add if word exists in index
            }
        }

        // Tier 2: Same-category words sorted by frequency
        String cat = categoryOf(word);
        records.values().stream()
            .filter(r -> r.category.equals(cat) && !r.word.equals(finalWord))
            .sorted((a, b) -> Integer.compare(b.frequency, a.frequency))
            .limit(10)
            .forEach(r -> related.add(r.word));

        // FIX Tier 3: Prefix-based related — words that share first 3 chars
        if (word.length() >= 3 && related.size() < 8) {
            String prefix3 = word.substring(0, 3);
            trie.suggest(prefix3, 20).stream()
                .filter(w -> !w.equals(finalWord) && !related.contains(w))
                .limit(4)
                .forEach(related::add);
        }

        // FIX Tier 4: Fuzzy/edit-distance related for short result sets
        if (related.size() < 5) {
            for (String candidate : records.keySet()) {
                if (related.size() >= 8) break;
                if (candidate.equals(finalWord)) continue;
                int d = editDistance(finalWord, candidate);
                if (d == 1 || d == 2) related.add(candidate);
            }
        }

        List<String> result = related.stream()
            .filter(w -> !w.equals(finalWord))
            .limit(8)
            .collect(Collectors.toList());

        StringBuilder arr = new StringBuilder("[");
        for (int i = 0; i < result.size(); i++) {
            if (i > 0) arr.append(",");
            String w = result.get(i);
            arr.append("{")
               .append("\"word\":").append(jsonStr(w)).append(",")
               .append("\"category\":").append(jsonStr(categoryOf(w)))
               .append("}");
        }
        arr.append("]");

        String json = "{\"status\":\"success\","
            + "\"word\":"     + jsonStr(word) + ","
            + "\"category\":" + jsonStr(cat)  + ","
            + "\"related\":"  + arr
            + "}";
        sendJson(ex, 200, json);
    }

    // ════════════════════════════════════════════════════════════════
    //  ENDPOINT: GET /categories
    // ════════════════════════════════════════════════════════════════
    static void handleCategories(HttpExchange ex) throws IOException {
        addCors(ex);
        if (isOptions(ex)) return;

        Map<String, Long> counts = records.values().stream()
            .collect(Collectors.groupingBy(r -> r.category, Collectors.counting()));

        StringBuilder arr = new StringBuilder("[");
        boolean first = true;
        for (Map.Entry<String, Long> e : counts.entrySet()) {
            if (!first) arr.append(",");
            arr.append("{\"name\":").append(jsonStr(e.getKey()))
               .append(",\"count\":").append(e.getValue()).append("}");
            first = false;
        }
        arr.append("]");

        sendJson(ex, 200, "{\"status\":\"success\",\"categories\":" + arr + "}");
    }

    // ════════════════════════════════════════════════════════════════
    //  ENDPOINT: GET /stats  — engine-wide statistics
    // ════════════════════════════════════════════════════════════════
    static void handleStats(HttpExchange ex) throws IOException {
        addCors(ex);
        if (isOptions(ex)) return;

        long totalSearches   = records.values().stream().mapToLong(r -> r.frequency).sum();
        long uniqueWords     = records.values().stream().filter(r -> r.frequency > 0).count();
        long totalWords      = records.size();
        OptionalDouble avgOpt = records.values().stream()
            .filter(r -> r.searchCount > 0)
            .mapToLong(SearchRecord::avgTimeMs)
            .average();
        long avgResponseTime = avgOpt.isPresent() ? (long) avgOpt.getAsDouble() : 0;

        // Top word
        String topWord = records.values().stream()
            .max(Comparator.comparingInt(r -> r.frequency))
            .map(r -> r.word).orElse("");

        String json = "{\"status\":\"success\","
            + "\"totalSearches\":"   + totalSearches   + ","
            + "\"uniqueSearched\":"  + uniqueWords     + ","
            + "\"totalWords\":"      + totalWords      + ","
            + "\"avgResponseMs\":"   + avgResponseTime + ","
            + "\"topWord\":"         + jsonStr(topWord)
            + "}";
        sendJson(ex, 200, json);
    }

    // ── Spell Correction ──────────────────────────────────────────────
    static String findClosestWord(String input) {
        String best = "";
        int bestDist = Integer.MAX_VALUE;
        // FIX: only check words of similar length to avoid poor suggestions
        int minLen = Math.max(1, input.length() - 2);
        int maxLen = input.length() + 2;
        for (String word : records.keySet()) {
            if (word.length() < minLen || word.length() > maxLen) continue;
            int d = editDistance(input, word);
            if (d < bestDist && d <= 2) {
                bestDist = d;
                best = word;
            }
        }
        return best;
    }

    static int editDistance(String a, String b) {
        int m = a.length(), n = b.length();
        // FIX: early exit for large length differences
        if (Math.abs(m - n) > 3) return Math.abs(m - n);
        int[][] dp = new int[m + 1][n + 1];
        for (int i = 0; i <= m; i++) dp[i][0] = i;
        for (int j = 0; j <= n; j++) dp[0][j] = j;
        for (int i = 1; i <= m; i++) {
            for (int j = 1; j <= n; j++) {
                dp[i][j] = a.charAt(i - 1) == b.charAt(j - 1)
                    ? dp[i - 1][j - 1]
                    : 1 + Math.min(dp[i - 1][j - 1], Math.min(dp[i - 1][j], dp[i][j - 1]));
            }
        }
        return dp[m][n];
    }

    // ── HTTP + JSON Helpers ───────────────────────────────────────────
    static void sendJson(HttpExchange ex, int code, String json) throws IOException {
        byte[] b = json.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        ex.sendResponseHeaders(code, b.length);
        try (OutputStream os = ex.getResponseBody()) {
            os.write(b);
        }
    }

    static void addCors(HttpExchange ex) {
        Headers h = ex.getResponseHeaders();
        h.set("Access-Control-Allow-Origin",  "*");
        h.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        h.set("Access-Control-Allow-Headers", "Content-Type");
    }

    static boolean isOptions(HttpExchange ex) throws IOException {
        if ("OPTIONS".equalsIgnoreCase(ex.getRequestMethod())) {
            ex.sendResponseHeaders(204, -1);
            return true;
        }
        return false;
    }

    static String getParam(HttpExchange ex, String key) {
        String q = ex.getRequestURI().getQuery();
        if (q == null) return null;
        for (String part : q.split("&")) {
            String[] kv = part.split("=", 2);
            if (kv.length == 2 && kv[0].equals(key)) {
                try {
                    return URLDecoder.decode(kv[1], "UTF-8");
                } catch (Exception e) {
                    return kv[1];
                }
            }
        }
        return null;
    } 

    static String jsonStr(String s) {
        if (s == null) return "\"\"";
        return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
    }

    static String buildError(String msg) {
        return "{\"status\":\"error\",\"suggestions\":[],"
            + "\"spellHint\":\"\",\"message\":" + jsonStr(msg) + "}";
    }
}