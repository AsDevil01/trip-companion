// Picks the picture for a place from its name or from anything a person typed. No drawing code here, so it is cheap to load.
const KINDS = ['hills', 'beach', 'backwaters', 'desert', 'snow', 'heritage', 'city'];

// Other names for places that have a picture, and places that look like one that has.
const ALSO: [RegExp, string][] = [
  [/\b(bangalore|bengaluru|nandi hills)\b/, 'bengaluru'],
  [/\b(mumbai|bombay|elephanta)\b/, 'mumbai'],
  [/\b(pune|poona)\b/, 'pune'],
  [/\b(new delhi|delhi|gurgaon|gurugram|noida)\b/, 'delhi'],
  [/\b(hyderabad|secunderabad)\b/, 'hyderabad'],
  [/\b(chennai|madras)\b/, 'chennai'],
  [/\b(kolkata|calcutta)\b/, 'kolkata'],
  [/\b(kochi|cochin|fort kochi)\b/, 'kochi'],
  [/\b(ahmedabad|vadodara|baroda)\b/, 'ahmedabad'],
  [/\b(coorg|kodagu|madikeri|kushalnagar)\b/, 'coorg'],
  [/\b(chikmagalur|chikkamagaluru|sakleshpur)\b/, 'chikmagalur'],
  [/\b(wayanad|thekkady|periyar)\b/, 'wayanad'],
  [/\b(ooty|coonoor|nilgiris?|udhagamandalam)\b/, 'ooty'],
  [/\b(kodaikanal|kodai)\b/, 'kodaikanal'],
  [/\b(munnar|vagamon|valparai)\b/, 'munnar'],
  [/\b(yercaud|yelagiri|horsley)\b/, 'yercaud'],
  [/\b(araku|vizag|visakhapatnam)\b/, 'araku valley'],
  [/\b(gokarna|murudeshwar|karwar|honnavar)\b/, 'gokarna'],
  [/\b(pondicherry|puducherry|pondy|auroville)\b/, 'pondicherry'],
  [/\b(varkala|kovalam|trivandrum|thiruvananthapuram)\b/, 'varkala'],
  [/\b(goa|panjim|panaji|palolem|anjuna|calangute|candolim)\b/, 'goa'],
  [/\b(alibaug|alibag|murud|kashid|diu|daman|sindhudurg|malvan|tarkarli)\b/, 'alibaug'],
  [/\b(puri|konark|bhubaneswar|dwarka|somnath)\b/, 'puri'],
  [/\b(andamans?|havelock|swaraj dweep|neil island|port blair|lakshadweep)\b/, 'andaman'],
  [/\b(alleppey|alappuzha|kumarakom|backwaters?|kollam|poovar)\b/, 'alleppey'],
  [/\b(hampi|badami|hospet)\b/, 'hampi'],
  [/\b(mysuru|mysore)\b/, 'mysuru'],
  [/\b(mahabalipuram|mamallapuram)\b/, 'mahabalipuram'],
  [/\b(udaipur|mount abu|bundi)\b/, 'udaipur'],
  [/\b(jaipur|ajmer|pushkar|amer)\b/, 'jaipur'],
  [/\b(jodhpur)\b/, 'jodhpur'],
  [/\b(agra|taj mahal|fatehpur sikri)\b/, 'agra'],
  [/\b(varanasi|banaras|benares|kashi|prayagraj|ayodhya|haridwar)\b/, 'varanasi'],
  [/\b(jaisalmer|bikaner|thar)\b/, 'jaisalmer'],
  [/\b(kutch|rann|bhuj)\b/, 'kutch'],
  [/\b(lonavala|khandala|matheran|karjat|lavasa)\b/, 'lonavala'],
  [/\b(mahabaleshwar|panchgani|satara|kaas)\b/, 'mahabaleshwar'],
  [/\b(igatpuri|bhandardara|nashik|nasik)\b/, 'igatpuri'],
  [/\b(rishikesh|shivpuri|devprayag)\b/, 'rishikesh'],
  [/\b(mussoorie|dehradun|landour|chakrata)\b/, 'mussoorie'],
  [/\b(nainital|bhimtal|ranikhet|almora|mukteshwar)\b/, 'nainital'],
  [/\b(shimla|kufri|chail|dalhousie|kasauli)\b/, 'shimla'],
  [/\b(manali|kasol|kullu|solang|tosh|jibhi|auli|gulmarg|bir billing|bir)\b/, 'manali'],
  [/\b(ladakh|leh|spiti|kaza|nubra|pangong|zanskar|kinnaur)\b/, 'ladakh'],
  [/\b(kashmir|srinagar|pahalgam|sonmarg|sonamarg)\b/, 'kashmir'],
  [/\b(gangtok|sikkim|pelling|lachung|tawang|mcleod ?ganj|dharamshala|dharamsala)\b/, 'gangtok'],
  [/\b(darjeeling|kalimpong|kurseong|siliguri)\b/, 'darjeeling'],
  [/\b(shillong|meghalaya|cherrapunji|cherrapunjee|sohra|dawki|mawlynnong)\b/, 'shillong'],
  [/\b(shantiniketan|santiniketan|bishnupur|bolpur)\b/, 'shantiniketan'],
  [/\b(amritsar|golden temple|wagah)\b/, 'amritsar'],
  [/\b(kanyakumari|cape comorin)\b/, 'kanyakumari'],
  [/\b(corbett|bandipur|kabini|nagarhole|ranthambh?ore|kanha|bandhavgarh|tadoba|pench|gir|kaziranga|mudumalai|dandeli|safari|serengeti|masai mara|kenya|tanzania)\b/, 'wild'],
  [/\b(bali|ubud|lombok|indonesia|gili)\b/, 'bali'],
  [/\b(phuket|krabi|koh samui|phi phi|koh tao|koh phangan)\b/, 'phuket'],
  [/\b(bangkok|pattaya|thailand|chiang mai|ayutthaya)\b/, 'bangkok'],
  [/\b(singapore)\b/, 'singapore'],
  [/\b(dubai|abu dhabi|uae|qatar|doha|oman|muscat)\b/, 'dubai'],
  [/\b(sri lanka|colombo|kandy|ella|galle|nuwara eliya|mirissa)\b/, 'sri lanka'],
  [/\b(maldives|maafushi|mauritius|seychelles|bora bora|fiji)\b/, 'maldives'],
  [/\b(kathmandu|pokhara|nepal|everest|annapurna)\b/, 'kathmandu and pokhara'],
  [/\b(bhutan|paro|thimphu|punakha)\b/, 'bhutan'],
  [/\b(vietnam|hanoi|ha ?long|hoi an|da nang|ho chi minh|saigon)\b/, 'vietnam'],
  [/\b(almaty|kazakhstan|tashkent|uzbekistan|georgia|tbilisi|gudauri|azerbaijan|baku|kyrgyzstan)\b/, 'almaty'],
  [/\b(langkawi|penang|malaysia|borneo|kota kinabalu|palawan|philippines)\b/, 'langkawi'],
  [/\b(paris|france|lyon)\b/, 'paris'],
  [/\b(london|england|uk|united kingdom)\b/, 'london'],
  [/\b(japan|tokyo|kyoto|osaka|hakone)\b/, 'japan'],
  [/\b(turkey|t[uü]rkiye|istanbul|cappadocia|antalya)\b/, 'turkey'],
  [/\b(egypt|cairo|giza|luxor)\b/, 'egypt'],
  [/\b(switzerland|zurich|interlaken|zermatt|lucerne|grindelwald|austria|innsbruck|hallstatt)\b/, 'switzerland'],
];
// States and regions, drawn as the place there most people mean.
const REGION: [RegExp, string][] = [
  [/\bkerala\b/, 'alleppey'],
  [/\brajasthan\b/, 'jaisalmer'],
  [/\bhimachal\b/, 'manali'],
  [/\b(uttarakhand|garhwal|kumaon)\b/, 'rishikesh'],
  [/\bkarnataka\b/, 'hampi'],
  [/\btamil ?nadu\b/, 'mahabalipuram'],
  [/\b(andhra|telangana)\b/, 'hyderabad'],
  [/\b(maharashtra|sahyadris?|konkan)\b/, 'lonavala'],
  [/\bgujarat\b/, 'kutch'],
  [/\bpunjab\b/, 'amritsar'],
  [/\b(odisha|orissa)\b/, 'puri'],
  [/\bwest bengal\b/, 'darjeeling'],
  [/\b(north ?east|assam|nagaland|arunachal|mizoram|manipur|tripura)\b/, 'shillong'],
  [/\bmadhya pradesh\b/, 'wild'],
  [/\beurope\b/, 'paris'],
];
// Words that say what kind of place it is.
const KIND: [RegExp, string][] = [
  [/\b(madurai|tirupati|tirumala|rameswaram|rameshwaram|thanjavur|tanjore|kanchipuram|trichy|tiruchirappalli|srirangam|chidambaram|kumbakonam|srisailam|tiruvannamalai|vellore|udupi|dharmasthala|kollur)\b/, 'any:gopuram'],
  [/\b(khajuraho|ujjain|omkareshwar|shirdi|mathura|vrindavan|bodh ?gaya|nathdwara|trimbakeshwar|vaishno devi|katra|kedarnath|badrinath|char ?dham)\b/, 'any:shikhara'],
  [/\b(gwalior|orchha|chittorgarh|kumbhalgarh|daulatabad|aurangabad|ajanta|ellora|bijapur|vijayapura|bidar|jhansi|lucknow|raigad)\b/, 'any:fort'],
  [/\b(backwaters?|houseboat)\b/, 'any:backwaters'],
  [/\b(beach|beaches|sea|coast|coastal|island|islands|surf|snorkel\w*|scuba|diving)\b/, 'any:beach'],
  [/\b(snow|ski|skiing|himalayas?|glacier|alps)\b/, 'any:snow'],
  [/\b(desert|dunes?|camel)\b/, 'any:desert'],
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
  let best: { id: string; at: number; word: string } | null = null;
  for (const src of goal.trim() ? [goal, t] : []) {
    for (const [re, id] of ALSO) {
      const m = re.exec(src);
      if (m && (!best || m.index < best.at)) best = { id, at: m.index, word: m[0].trim() };
    }
    if (best) return { id: best.id, known: true, word: best.word };
  }
  for (const [re, id] of [...REGION, ...KIND]) {
    const m = re.exec(goal) ?? re.exec(t);
    if (m) return { id, known: false, word: m[0].trim() };
  }
  if (theme && KINDS.includes(theme)) return { id: `any:${theme}`, known: false };
  return { id: 'any:plain', known: false };
}

