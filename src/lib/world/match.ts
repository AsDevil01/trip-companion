// Picks the picture for a place from its name or from anything a person typed. No drawing code here, so it is cheap to load.
const KINDS = ['hills', 'beach', 'backwaters', 'desert', 'snow', 'heritage', 'city'];

// Places with a photo of their own, by the names people use for them. A photo is only used for the place it shows and
// the country right around it: people know what their own temple or beach looks like.
const OWN: [RegExp, string][] = [
  [/\b(bangalore|bengaluru)\b/, 'bengaluru'],
  [/\b(mumbai|bombay|elephanta)\b/, 'mumbai'],
  [/\b(pune|poona)\b/, 'pune'],
  [/\b(new delhi|delhi)\b/, 'delhi'],
  [/\b(hyderabad|secunderabad)\b/, 'hyderabad'],
  [/\b(chennai|madras)\b/, 'chennai'],
  [/\b(kolkata|calcutta)\b/, 'kolkata'],
  [/\b(kochi|cochin|fort kochi)\b/, 'kochi'],
  [/\b(ahmedabad)\b/, 'ahmedabad'],
  [/\b(coorg|kodagu|madikeri|kushalnagar)\b/, 'coorg'],
  [/\b(chikmagalur|chikkamagaluru|mullayanagiri)\b/, 'chikmagalur'],
  [/\b(wayanad)\b/, 'wayanad'],
  [/\b(ooty|coonoor|nilgiris?|udhagamandalam|kotagiri)\b/, 'ooty'],
  [/\b(kodaikanal|kodai)\b/, 'kodaikanal'],
  [/\b(munnar)\b/, 'munnar'],
  [/\b(yercaud)\b/, 'yercaud'],
  [/\b(araku)\b/, 'araku valley'],
  [/\b(vizag|visakhapatnam)\b/, 'vizag'],
  [/\b(gokarna)\b/, 'gokarna'],
  [/\b(pondicherry|puducherry|pondy|auroville)\b/, 'pondicherry'],
  [/\b(varkala)\b/, 'varkala'],
  [/\b(goa|panjim|panaji|palolem|anjuna|calangute|candolim|baga|vagator)\b/, 'goa'],
  [/\b(alibaug|alibag|murud|kashid)\b/, 'alibaug'],
  [/\b(puri)\b/, 'puri'],
  [/\b(konark)\b/, 'konark'],
  [/\b(andamans?|havelock|swaraj dweep|neil island|port blair)\b/, 'andaman'],
  [/\b(alleppey|alappuzha|kumarakom)\b/, 'alleppey'],
  [/\b(hampi|hospet)\b/, 'hampi'],
  [/\b(mysuru|mysore)\b/, 'mysuru'],
  [/\b(mahabalipuram|mamallapuram)\b/, 'mahabalipuram'],
  [/\b(madurai)\b/, 'madurai'],
  [/\b(tirupati|tirumala)\b/, 'tirupati'],
  [/\b(rameswaram|rameshwaram|dhanushkodi)\b/, 'rameswaram'],
  [/\b(udaipur)\b/, 'udaipur'],
  [/\b(jaipur|amer)\b/, 'jaipur'],
  [/\b(jodhpur)\b/, 'jodhpur'],
  [/\b(agra|taj mahal|fatehpur sikri)\b/, 'agra'],
  [/\b(varanasi|banaras|benares|kashi)\b/, 'varanasi'],
  [/\b(ayodhya)\b/, 'ayodhya'],
  [/\b(mathura|vrindavan|govardhan|barsana)\b/, 'mathura'],
  [/\b(lucknow)\b/, 'lucknow'],
  [/\b(khajuraho)\b/, 'khajuraho'],
  [/\b(gwalior)\b/, 'gwalior'],
  [/\b(aurangabad|sambhaji ?nagar)\b/, 'aurangabad'],
  [/\b((?:ajanta (?:and )?)?ellora)\b/, 'ellora'],
  [/\b(ujjain)\b/, 'ujjain'],
  [/\b(jaisalmer|thar)\b/, 'jaisalmer'],
  [/\b(kutch|kachchh|rann|bhuj)\b/, 'kutch'],
  [/\b(lonavala|khandala|karjat|lavasa)\b/, 'lonavala'],
  [/\b(mahabaleshwar|panchgani|satara|kaas)\b/, 'mahabaleshwar'],
  [/\b(igatpuri|bhandardara)\b/, 'igatpuri'],
  [/\b(rishikesh|shivpuri)\b/, 'rishikesh'],
  [/\b(haridwar|hardwar)\b/, 'haridwar'],
  [/\b(mussoorie|landour)\b/, 'mussoorie'],
  [/\b(nainital)\b/, 'nainital'],
  [/\b(shimla|simla)\b/, 'shimla'],
  [/\b(manali|kullu|solang)\b/, 'manali'],
  [/\b(dharamshala|dharamsala|mcleod ?ganj|triund)\b/, 'dharamshala'],
  [/\b(spiti|kaza|tabo)\b/, 'spiti'],
  [/\b(ladakh|leh|nubra|pangong|zanskar)\b/, 'ladakh'],
  [/\b(kashmir|srinagar|pahalgam|sonmarg|sonamarg|gulmarg)\b/, 'kashmir'],
  [/\b(gangtok|sikkim|pelling|lachung)\b/, 'gangtok'],
  [/\b(darjeeling|kalimpong|kurseong)\b/, 'darjeeling'],
  [/\b(shillong|meghalaya|cherrapunji|cherrapunjee|sohra|dawki|mawlynnong)\b/, 'shillong'],
  [/\b(shantiniketan|santiniketan|bolpur)\b/, 'shantiniketan'],
  [/\b(amritsar|golden temple|wagah)\b/, 'amritsar'],
  [/\b(kanyakumari|cape comorin)\b/, 'kanyakumari'],
  [/\b(bali|ubud|indonesia)\b/, 'bali'],
  [/\b(phuket|krabi|phi phi)\b/, 'phuket'],
  [/\b(bangkok|thailand)\b/, 'bangkok'],
  [/\b(singapore)\b/, 'singapore'],
  [/\b(dubai|uae)\b/, 'dubai'],
  [/\b(sri lanka|galle|colombo|mirissa)\b/, 'sri lanka'],
  [/\b(maldives|maafushi)\b/, 'maldives'],
  [/\b(kathmandu|pokhara|nepal)\b/, 'kathmandu and pokhara'],
  [/\b(bhutan|paro|thimphu|punakha)\b/, 'bhutan'],
  [/\b(vietnam|hanoi|ha ?long)\b/, 'vietnam'],
  [/\b(almaty|kazakhstan)\b/, 'almaty'],
  [/\b(langkawi|malaysia)\b/, 'langkawi'],
  [/\b(paris|france)\b/, 'paris'],
  [/\b(london|england|uk|united kingdom)\b/, 'london'],
  [/\b(japan|tokyo|hakone|mount fuji)\b/, 'japan'],
  [/\b(istanbul)\b/, 'istanbul'],
  [/\b(turkey|t[uü]rkiye|cappadocia)\b/, 'turkey'],
  [/\b(egypt|cairo|giza)\b/, 'egypt'],
  [/\b(switzerland|zurich|interlaken|zermatt|lucerne|grindelwald)\b/, 'switzerland'],
];
// Places without one: a photo of the same kind of country. The picture then says where it was really taken.
const LIKE: [RegExp, string][] = [
  [/\b(nandi hills|sakleshpur|thekkady|vagamon|valparai|yelagiri|horsley|matheran|mount abu|dalhousie|kasauli|kufri|chail|dehradun|chakrata|bhimtal|ranikhet|almora|mukteshwar|devprayag|siliguri|chiang mai|kandy|ella|nuwara eliya|lambasingi|panchmarhi|pachmarhi|agumbe|kudremukh|jibhi|tirthan|kasol|tosh|lansdowne|binsar|saputara)\b/, 'any:hills'],
  [/\b(kovalam|murudeshwar|karwar|honnavar|udupi|diu|daman|sindhudurg|malvan|tarkarli|ganpatipule|ratnagiri|digha|mandarmani|lakshadweep|kannur|bekal|poovar|lombok|gili|koh samui|koh tao|koh phangan|pattaya|mauritius|seychelles|bora bora|fiji|penang|borneo|kota kinabalu|palawan|philippines|boracay|hoi an|da nang|phu quoc|trincomalee|unawatuna|tulum|hawaii|zanzibar)\b/, 'any:beach'],
  [/\b(kollam|kuttanad|ashtamudi)\b/, 'any:backwaters'],
  [/\b(kinnaur|lahaul|auli|tawang|everest|annapurna|valley of flowers|georgia|gudauri|kyrgyzstan|austria|innsbruck|hallstatt|iceland|norway|alaska|patagonia)\b/, 'any:snow'],
  [/\b(bikaner|pushkar|osian|oman|qatar|abu dhabi|jordan|wadi rum|morocco|sahara)\b/, 'any:desert'],
  [/\b(thanjavur|tanjore|kanchipuram|trichy|tiruchirappalli|srirangam|chidambaram|kumbakonam|srisailam|tiruvannamalai|vellore|srikalahasti|guruvayur|sabarimala|palani)\b/, 'any:gopuram'],
  [/\b(omkareshwar|shirdi|bodh ?gaya|nathdwara|trimbakeshwar|vaishno devi|katra|kedarnath|badrinath|char ?dham|bhubaneswar|dwarka|somnath|prayagraj|allahabad|deoghar|kamakhya|ajmer|nashik|nasik)\b/, 'any:shikhara'],
  [/\b(orchha|chittorgarh|chittaurgarh|kumbhalgarh|daulatabad|bijapur|vijayapura|bidar|jhansi|raigad|bundi|ranthambh?ore fort)\b/, 'any:fort'],
  [/\b(badami|pattadakal|aihole|belur|halebidu|sanchi|ajanta|bishnupur|patan|modhera)\b/, 'any:heritage'],
  [/\b(gurgaon|gurugram|noida|ghaziabad|faridabad|vadodara|baroda|surat|rajkot|indore|bhopal|nagpur|jabalpur|raipur|ranchi|patna|kanpur|chandigarh|ludhiana|coimbatore|trivandrum|thiruvananthapuram|kozhikode|calicut|thrissur|mangaluru|mangalore|hubballi|hubli|belagavi|vijayawada|warangal|guwahati|cuttack|jamshedpur|dhanbad|meerut|bareilly|navi mumbai|thane)\b/, 'any:city'],
  [/\b(corbett|bandipur|kabini|nagarhole|ranthambh?ore|kanha|bandhavgarh|tadoba|pench|gir|kaziranga|mudumalai|dandeli|periyar|satpura|safari|sundarbans?)\b/, 'wild'],
];
// States and regions: the photo of a place inside them.
const REGION: [RegExp, string][] = [
  [/\bkerala\b/, 'alleppey'],
  [/\brajasthan\b/, 'jaisalmer'],
  [/\bhimachal\b/, 'manali'],
  [/\b(uttarakhand|garhwal|kumaon)\b/, 'rishikesh'],
  [/\bkarnataka\b/, 'hampi'],
  [/\btamil ?nadu\b/, 'mahabalipuram'],
  [/\bandhra\b/, 'vizag'],
  [/\btelangana\b/, 'hyderabad'],
  [/\b(maharashtra|sahyadris?|konkan)\b/, 'lonavala'],
  [/\bgujarat\b/, 'kutch'],
  [/\bpunjab\b/, 'amritsar'],
  [/\buttar pradesh\b/, 'varanasi'],
  [/\bmadhya pradesh\b/, 'khajuraho'],
  [/\b(odisha|orissa)\b/, 'puri'],
  [/\bwest bengal\b/, 'darjeeling'],
  [/\bnorth ?east\b/, 'shillong'],
  [/\b(assam|nagaland|arunachal|mizoram|manipur|tripura)\b/, 'any:hills'],
  [/\beurope\b/, 'paris'],
];
// Words that say what kind of place it is.
const KIND: [RegExp, string][] = [
  [/\b(backwaters?|houseboat)\b/, 'any:backwaters'],
  [/\b(beach|beaches|sea|coast|coastal|island|islands|surf|snorkel\w*|scuba|diving)\b/, 'any:beach'],
  [/\b(snow|ski|skiing|himalayas?|glacier|alps)\b/, 'any:snow'],
  [/\b(desert|dunes?|camel)\b/, 'any:desert'],
  [/\b(wildlife|jungle|tigers?|elephants?)\b/, 'wild'],
  [/\b(temples?|heritage|ruins|forts?|palaces?|pilgrim\w*|monuments?)\b/, 'any:heritage'],
  [/\b(hills?|hill station|trek|trekking|coffee|tea|waterfalls?|falls|forest|mountains?|valley|camping)\b/, 'any:hills'],
  [/\b(city|cities|shopping|museums?|nightlife|food walk|concert)\b/, 'any:city'],
];
const clean = (t: string) => ` ${t.toLowerCase().replace(/[^a-zü ]+/g, ' ').replace(/\s+/g, ' ')} `;

export type Match = {
  id: string;
  /** True when this is the place itself, not just its kind. */
  known: boolean;
  /** The words that named it, as typed (lower case): "gokarna", "hills". */
  word?: string;
};
/** The picture for a place name or anything a person typed. Theme helps when the name isn't known. */
export function sceneFor(text: string | null | undefined, theme?: string | null): Match {
  const t = clean(text ?? '');
  // The place named first in what they typed wins, but where they're coming from doesn't count.
  const goal = t.replace(/ (?:from|leaving|starting in) (?:new delhi|navi mumbai|fort kochi|[a-z]+)(?= )/g, ' ');
  let best: { id: string; at: number; word: string; known: boolean } | null = null;
  for (const [list, known] of [[OWN, true], [LIKE, false]] as const)
    for (const [re, id] of list) {
      const m = re.exec(goal);
      if (m && (!best || m.index < best.at)) best = { id, at: m.index, word: m[0].trim(), known };
    }
  if (best) return { id: best.id, known: best.known, word: best.word };
  for (const [re, id] of [...REGION, ...KIND]) {
    const m = re.exec(goal);
    if (m) return { id, known: false, word: m[0].trim() };
  }
  if (theme && KINDS.includes(theme)) return { id: `any:${theme}`, known: false };
  return { id: 'any:plain', known: false };
}

