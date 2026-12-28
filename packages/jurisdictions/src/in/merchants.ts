import { names, type Names } from '../merchants';

/** Companies people in India pay, as bank statements name them. */
export const merchants: Names = {
  groceries: names(`
    bigbasket*, big basket, bbnow, bb daily, bbdaily, innovative retail, blinkit*, grofers*, zepto*,
    kiranakart*, instamart*, swiggy instamart, swiggy stores, swiggystores, dmart*, d mart,
    avenue supermarts, avenue e commerce, jiomart*, reliance fresh, reliance smart, smart bazaar,
    smart point, big bazaar, more retail, more supermarket, more megastore, spencers*, spencer s,
    natures basket, nature s basket, star bazaar, starquik, ratnadeep, heritage fresh, nilgiris,
    licious*, freshtohome*, fresh to home, countrydelight*, country delight, milkbasket*,
    milk basket, mother dairy, amul, nandini milk, aavin, supr daily, amazon pay grocer*,
    amazonpaygrocer*, amazon fresh, amazon now, flipkart minutes, vishal mega mart, metro cash,
    lulu hypermarket, hypercity, spar hypermarket, safal, otipy, dunzo*, meatigo, tendercuts,
    zappfresh, foodhall, le marche, modern bazaar, sahakari bhandar, easyday, reliance freshpik`),
  food_delivery: names(`
    swiggy*, bundl technologies, zomato*, eternal limited, eatsure*, rebel foods, faasos*,
    behrouz*, box8*, freshmenu*, magicpin*, ownly, toing`),
  dining: names(`
    swiggy dine*, swiggydine*, zomato dine*, zomatodine*, eazydiner*, dineout*, district dining,
    districtdining*, dominos*, domino s, jubilant food*, pizza hut, pizzahut*, kfc*, devyani*,
    sapphire foods, mcdonald*, mc donald*, hardcastle*, connaught plaza, burger king, burgerking*,
    restaurant brands, subway, starbucks*, tata starbucks, cafe coffee day, coffee day, ccd,
    barista, third wave coffee, blue tokai, chaayos*, chai point, chaipoint*, haldiram*, bikanervala*,
    bikaner*, barbeque nation, barbequenation*, wow momo, wowmomo*, taco bell, tacobell*, costa coffee,
    tim hortons, baskin robbins, naturals ice cream, natural ice cream, cream stone, theobroma*,
    saravana bhavan, sagar ratna, social offline, impresario, absolute barbecue*, paradise food*,
    behrouz biryani, biryani by kilo, california burrito, burger singh, krispy kreme, dunkin*,
    popeyes, wendys, nandos, mainland china, speciality restaurants, keventers, havmor*`),
  fuel: names(`
    indian oil*, indianoil*, iocl, bharat petroleum, bharatpetroleum*, bpcl*, hindustan petroleum,
    hpcl*, hp pay, hppay*, shell india, nayara*, essar oil, jio bp, jiobp*, indraprastha gas cng,
    ather grid, tata power ev, statiq, chargezone, bolt earth`),
  cab: names(`
    uber*, ola, olacabs*, ola cabs, ani technologies, rapido*, roppen*, namma yatri, nammayatri*,
    juspay yatri, blusmart*, blu smart, meru cab*, indrive*, bharat taxi, quick ride, yulu*`),
  public_transport: names(`
    metro rail*, metrorail*, delhi metro, dmrc*, bmrc*, bmrcl*, namma metro, mumbai metro, mmrda,
    mmmocl, chennai metro, cmrl*, hyderabad metro, ltmrhl*, kochi metro, kmrl*, kolkata metro,
    pune metro, noida metro, nmrc, ncrtc, bmtc*, best undertaking, chalo*, delhi transport*, dtc,
    irctc uts, uts, pmpml, tummoc*`),
  vehicle_upkeep: names(`
    fastag*, netc, netc fastag, ihmcl, park plus, parkplus*, gomechanic*, go mechanic,
    maruti service, castrol, mrf tyres, ceat, apollo tyres, spinny, cars24*, parivahan*, echallan`),
  travel: names(`
    irctc*, indian railway*, makemytrip*, make my trip, goibibo*, ibibo*, redbus*, red bus,
    cleartrip*, yatra online, easemytrip*, ease my trip, ixigo*, le travenues, confirmtkt*, abhibus*,
    agoda*, booking com, bookingcom*, airbnb*, oyo*, oravel*, treebo*, fabhotel*, zostel*, hostelworld,
    indigo, interglobe aviation, goindigo*, air india*, airindia*, vistara*, spicejet*, akasa air,
    akasaair*, sna akasa, emirates, etihad, singapore airlines, lufthansa, zoomcar*, zoom car,
    revv, savaari*, zingbus*, intrcity*, ksrtc*, msrtc*, tsrtc*, tgsrtc*, apsrtc*, upsrtc*, gsrtc*,
    rsrtc*, tnstc*, setc, taj hotels, indian hotels, itc hotels, marriott*, lemon tree, ginger hotels,
    club mahindra, mahindra holidays, thomas cook, sotc, expedia*, trivago, skyscanner, vfs global,
    vfsglobal*, atlys*, klook*, tripadvisor`),
  electricity: names(`
    bescom*, hescom, gescom, mescom, cesc*, tata power*, tatapower*, adani electricity,
    adanielectricity*, msedcl*, mahadiscom*, mahavitaran*, bses*, tneb*, tangedco*, tgspdcl*, tsspdcl*,
    apspdcl*, apepdcl*, kseb*, uppcl*, pspcl*, uhbvn*, dhbvn*, wbsedcl*, torrent power, torrentpower*,
    mpez, mppkvvcl, mgvcl, dgvcl, pgvcl, ugvcl, jvvnl, avvnl, jdvvnl, nbpdcl, sbpdcl, jbvnl, tpddl,
    npcl, electricity`),
  water: names(`
    bwssb*, delhi jal board, djb, hmwssb*, cmwssb, mcgm water, water board, jal board, jal nigam`),
  gas: names(`
    indane*, bharat gas, bharatgas*, hp gas, hpgas*, indraprastha gas, igl, mahanagar gas,
    mahanagargas*, adani gas, adani total gas, gail gas, gujarat gas, piped gas, lpg`),
  mobile: names(`
    jio, reliance jio*, reliancejio*, jio prepaid, jio postpaid, jio recharge, airtel*, bharti airtel,
    vodafone*, vodafone idea, vi postpaid, vi prepaid, vi recharge, bsnl*, mtnl, mobile recharge`),
  broadband: names(`
    jiofiber*, jio fiber, jio fibre, air fiber, airfiber*, jioairfiber*, airtel broadband,
    airtel xstream, airtel fiber, act fibernet, actfibernet*, atria convergence*, hathway*,
    tikona*, excitel*, you broadband, spectra, spectranet, netplus, bsnl ftth, alliance broadband,
    asianet broadband, broadband, tata play fiber`),
  dth: names(`
    tata play, tataplay*, tata sky, tatasky*, dish tv, dishtv*, d2h, videocon d2h, sun direct,
    sundirect*, airtel dth, airtel digital tv, siti cable, den networks, dth recharge`),
  shopping: names(`
    amazon*, flipkart*, myntra*, ajio*, meesho*, nykaa*, fsn brands, fsn e commerce, tata cliq,
    tatacliq*, tata neu, tataneu*, snapdeal*, shopsy*, firstcry*, lenskart*, croma*, infiniti retail,
    reliance digital, reliancedigital*, vijay sales, vijaysales*, reliance retail, reliance trends,
    trends, trends footwear, yousta, westside*, zudio*, trent limited, pantaloons*, shoppers stop,
    shoppersstop*, lifestyle international, life style, landmarklifestyle*, max fashion, max retail,
    landmarkmax*, style union, h m, hennes*, zara india, inditex*, uniqlo*, marks and spencer*, decathlon*,
    ikea*, pepperfry*, urban ladder, urbanladder*, home centre, homecentre, wakefit*, sleepwell,
    fabindia*, manyavar, raymond shop, raymond ready*, peter england, allen solly, van heusen, louis philippe,
    arvind lifestyle, levis*, puma, adidas*, nike, bata, woodland*, skechers*, metro shoes, mochi shoes,
    crocs*, boat lifestyle, imagine marketing, apple store, apple india, samsung*, oneplus*, xiaomi*,
    miniso*, mr diy, mrdiy*, crossword*, sapna book*, hamleys, chumbak, bewakoof*, the souled store,
    souledstore*, snitch, urbanic, shein*, titan, titan company, world of titan, fastrack, sonata,
    casio, tanishq*, caratlane*, bluestone*, kalyan jewel*, malabar gold*, joyalukkas*, giva,
    mamaearth*, honasa*, purplle*, mcaffeine*, sugar cosmetics, the body shop, bath and body works,
    supertails*, heads up for tails, ebay*, aliexpress*, etsy*, lulu international*, nexus mall`),
  subscriptions: names(`
    netflix*, hotstar*, jiohotstar*, disney hotstar, amazon prime, prime video, primevideo*,
    spotify*, youtube*, google youtube, sonyliv*, sony liv, zee5*, jiosaavn*, saavn*, gaana*, wynk*,
    apple services, apple media*, apple com bill, itunes*, google play, googleplay*, playstore*,
    google one, googleone*, google cloud, googlecloud*, icloud*, microsoft*, adobe*, canva*, notion,
    dropbox*, github*, openai*, chatgpt*, anthropic*, claude ai, cursor ai, perplexity*, linkedin*,
    paddle*, godaddy*, hostinger*, namecheap*, digitalocean*, audible*, kindle*, kuku fm, kukufm*,
    pocket fm, times prime, timesprime*, the ken, the hindu, inshorts, medium com, figma*, zoom us,
    grammarly*, truecaller*, tinder*, bumble*, hinge, swiggy one, zomato gold, amazon prime recur*`),
  outings: names(`
    bookmyshow*, book my show, bigtree*, pvr*, inox*, cinepolis*, miraj cinemas, paytm insider,
    insider in, districtm*, district m, district movie*, district rzp, wonderla*, imagicaa*, smaaash*,
    timezone, fun city, dream11*, mpl, my11circle*, steampowered*, steamgames*, valve corp*, playstation*,
    xbox*, nintendo*, xsolla*, nazara, playo*, hudle*`),
  medical: names(`
    apollo pharmac*, apollopharmac*, apollo 24*, apollo247*, apollo hospital*, apollo clinic,
    apollo diagnostic*, medplus*, netmeds*, pharmeasy*, tata 1mg, 1mg*, tata1mg*, practo*, mfine,
    fortis*, manipal hospital*, max healthcare, max hospital*, narayana health, narayana hrudayalaya,
    aster cmi*, aster medcity, aster dm, columbia asia, cloudnine*, rainbow hospital*, medanta*, aiims, kokilaben*, lilavati,
    dr lal path*, lal pathlabs, thyrocare*, metropolis health*, srl diagnostics, agilus*,
    redcliffe*, healthians*, orange health, orangehealth*, clove dental, sabka dentist, wellness forever,
    noble plus, frank ross, truemeds*, dr agarwal*, vasan eye, amaha*, lybrate*`),
  fitness: names(`
    cult fit, cultfit*, curefit*, cure fit, golds gym, gold s gym, anytime fitness, fitpass*,
    fitternity*, healthifyme*, snap fitness, talwalkars*, crossfit*, strava*`),
  personal_care: names(`
    urban company, urbancompany*, urbanclap*, lakme salon, lakme lever, naturals salon, jawed habib,
    looks salon, enrich salon, toni guy, bodycraft*, green trends, yes madam, yesmadam*`),
  education: names(`
    byjus*, byju s, unacademy*, vedantu*, physicswallah*, physics wallah, pw live, coursera*, udemy*,
    upgrad*, simplilearn*, great learning, scaler academy, interviewbit*, khan academy, duolingo*,
    whitehat jr, cuemath*, toppr*, aakash educational, allen career, fiitjee*, ignou*, nptel, edx,
    kidzee*, eurokids*`),
  giving: names(`
    ketto*, milaap*, give india, giveindia*, impactguru*, akshaya patra, akshayapatra*, goonj,
    child rights and you, smile foundation, unicef*, save the children, pm cares, pmcares*, red cross,
    ttd, tirumala*, shirdi sai*, siddhivinayak, iskcon*, ferns n petals, fernsnpetals*, igp com`),
  insurance: names(`
    lic, lic of india, licindia*, life insurance corp*, hdfc life, hdfclife*, hdfc ergo, hdfcergo*,
    icici prudential life, icici pru life, iciciprulife*, icici lombard, icicilombard*, sbi life,
    sbilife*, sbi general, max life, maxlife*, axis max life, bajaj allianz*, bajajallianz*, tata aia,
    tata aig, tataaia*, tataaig*, kotak life, pnb metlife, star health, starhealth*, niva bupa,
    nivabupa*, care health, carehealth*, aditya birla health, manipalcigna*, acko*, godigit*,
    go digit, digit insurance, policybazaar*, policy bazaar, ditto insurance, new india assurance,
    oriental insurance, united india insurance, national insurance, reliance general, reliance nippon life,
    royal sundaram, cholamandalam ms, iffco tokio, future generali, postal life insurance`),
  mutual_funds: names(`
    indian clearing corp*, iccl*, bse star mf, bsestarmf*, bse limited mf, nse mf, nsemf*, mf utilit*,
    mfutilit*, kuvera*, et money, etmoney*, mutual fund, mutualfund*, bse mutual fund, coin zerodha,
    scripbox*, paytm money mf, camsonline, kfintech*, niyogin, sbi mf, sbimf*, hdfc mf, hdfcmf*, hdfc amc,
    icici pru mf, icici prudential mutual*, axis mf, axismf*, nippon india mf, nippon india mutual*,
    kotak mf, kotakmf*, mirae asset*, ppfas*, parag parikh*, quant mf, dsp mf, dspim*, uti mf, utimf*,
    aditya birla sun life mutual*, adityabirlasunlife mf*, tata mf, motilal oswal mf, edelweiss mutual*,
    franklin templeton*, canara robeco*, invesco mutual*, sip`),
  stocks: names(`
    zerodha*, groww*, nextbillion*, billionbrains*, upstox*, rksv*, angel one, angelone*, angel broking,
    icici direct, icicidirect*, icici securities, hdfc securities, hdfcsec*, kotak securities,
    kotaksecurities*, sharekhan*, motilal oswal*, 5paisa*, dhanhq*, moneylicious*, paytm money, paytmmoney*,
    indmoney*, ind money, indstocks*, ind stocks, finzoom*, fyers*, axis direct, axis securities,
    sbi securities, sbicap*, smallcase*, vested finance, vestedfinance*, stockal*, iifl securities,
    nuvama*, geojit*, nse clearing, coindcx*, coinswitch*, wazirx*, zebpay*, binance*, delta exchange`),
  ppf: names(`ppf, public provident*`),
  nps: names(`nps, npstrust*, nps trust, npscra*, enps*, national pension*, protean egov*`),
  deposits: names(
    `stable money, stablemoney*, recurring deposit, fixed deposit, post office savings`,
  ),
  gold: names(
    `safegold*, safe gold, mmtc pamp, digital gold, augmont*, jar app, changejar*, gullak*`,
  ),
  home_loan: names(`
    lic housing*, lichfl*, hdfc ltd home, pnb housing*, indiabulls housing*, sammaan capital,
    bajaj housing*, tata capital housing*, aadhar housing*, aavas*, can fin homes, canfin*, home loan,
    housing finance, home first finance, housing loan`),
  vehicle_loan: names(`
    kotak mahindra prime, kotakmahprime*, kotak mahprime*, mahindra finance, mahindra and mahindra fin*,
    tvs credit, tvscredit*, hero fincorp, herofincorp*, bajaj auto fin*, toyota financial*,
    shriram finance, shriram transport*, cholamandalam invest*, sundaram finance, hdb auto*, car loan,
    auto loan, vehicle loan, two wheeler loan, bike loan`),
  loan_repayment: names(`
    bajaj finance, bajajfinance*, bajaj finserv, bajajfinserv*, tata capital, tatacapital*,
    hdb financial*, hdbfs*, idfc first loan, kreditbee*, krazybee*, moneyview*, money view, whizdm*,
    navi finserv, navi technologies, navi loan, cashe*, earlysalary*, fibe, fibe india, slice repay*, slice borrow*,
    repayment*, borrowrepay*, loanrepay*, lazypay*, simpl, getsimpl*, zestmoney*, kissht*, stashfin*, mpokket*, paysense*,
    dmi finance, l t finance, aditya birla finance, muthoot*, manappuram*, iifl finance, fullerton*,
    smfg india, poonawalla*, credila*, avanse*, home credit, homecredit*, prefr*, kisetsu*,
    personal loan, education loan, gold loan, emi`),
  card_payment: names(`
    cred club, credclub*, cred bill*, sbi card*, sbicard*, amex*, american express, hdfc credit card,
    icici credit card, axis credit card, kotak credit card, one card, onecard*, fpl technologies,
    credit card, creditcard*, cc payment, ccpay, billdesk cc`),
  own_transfer: names(`
    amazon pay balance, amazonpaybalance*, paytm wallet, paytm add money, addmoney, add money,
    mobikwik wallet, phonepe wallet, wallet load, self transfer, own account, transfer to pot`),
  tax: names(`
    income tax*, incometax*, cbdt, tin nsdl, itd, direct tax, advance tax, gst payment, gstn,
    property tax, professional tax, stamp duty, bbmp`),
  home_upkeep: names(
    `mygate*, nobroker*, nobrokerhood*, adda io, livspace*, homelane*, asian paints*`,
  ),
  rent: names(
    `nestaway*, stanza living, zolo*, zolostays*, colive, housing com rent, rentomojo*, furlenco*`,
  ),
};

/**
 * Words in the name of a small business that say what it sells. Looked for
 * only when no company above matches.
 */
export const trades: Names = {
  groceries: names(`
    supermarket*, supermarke*, super market, hypermarket*, hypermarke*, mini mart, minimart, kirana*,
    provision*, general store*, grocer*, vegetable*, veggies, fruit, fruits, dairy, milk, milk parlour,
    departmental*, ration, rice mart, meat, chicken centre, chicken center, fish market, eggs, organics`),
  dining: names(`
    restaurant*, restauran*, restaura, resto, cafe*, caffe, coffee, tea stall, tea shop, chai*, chaat*,
    chat bhandar, baker*, bakehouse, bake house, cakes, sweet, sweets, sweetmart, mithai*, tiffin*,
    dhaba*, biryani*, biriyani*, pizza*, burger*, kitchen, bhavan, bhojanalaya, juice*, ice cream*,
    gelato*, icecream*, eatery, eateries, foods, food court, foodcourt, food plaza, food point, mess,
    canteen, caterers, catering, bar and, brewery, brew, brewing, pub, lounge, grill, grills, barbeque,
    barbecue, bbq, momo, momos, paratha*, parantha*, dosa*, idli*, idly*, udupi, darshini, shawarma*,
    kebab*, kabab*, snacks, samosa*, puchka*, pani puri, fast food, food corner, noodles, sushi, ramen,
    pancake*, waffle*, dessert*, thali, patisserie`),
  fuel: names(
    `petrol*, petroleum*, petro, fuel, fuels, fuelling, filling station, service station, cng`,
  ),
  cab: names(`auto driver, taxi*, cabs, cab service, travels taxi`),
  vehicle_upkeep: names(`
    parking, toll, toll plaza, automobiles, auto care, car care, car wash, motor works, motors service,
    garage, tyre*, puncture, auto works, bike service`),
  travel: names(
    `travels, tours, tourism, holidays, resort, resorts, hostel, homestay, airlines, airways`,
  ),
  shopping: names(`
    textile*, silks, sarees, garments, fashion*, apparel*, clothing, footwear, shoes, jewell*, jewel*,
    electronics, electricals, furniture*, furnishing*, mobiles, stationer*, book store, bookstore,
    books, gift shop, gifts, toys, cosmetic*, opticals, boutique, tailor*, hardware, plastics, novelty,
    emporium`),
  outings: names(
    `cinema*, cinemas, movies, theatre*, multiplex, museum, zoo, amusement, gaming, bowling`,
  ),
  medical: names(`
    pharma*, pharmac*, medical, medicals, medico*, medicine*, chemist*, druggist*, hospital, hospitals, clinic*,
    diagnostic*, pathology, path lab, dental*, dentist*, nursing home, healthcare, eye care, optician*,
    physiotherapy, ayurved*, homeo*, labs`),
  fitness: names(`gym, gymnasium, fitness, fitne, yoga, sports club, swimming, badminton`),
  personal_care: names(`
    salon*, saloon, parlour, beauty*, spa, hair*, barber*, unisex, mens salon, laundr*, laundro, dry clean*,
    dryclean*, nail studio, tattoo*`),
  education: names(`
    school*, college*, university, vidyalaya*, vidya mandir, academy, institute, tuition*, tutorial*,
    coaching, classes, education*, exam fee, school fees, playschool, library`),
  giving: names(
    `temple*, mandir*, masjid, church, gurudwara, charitable, trust, foundation, ngo, donation*`,
  ),
  rent: names(`house rent, room rent, rent, pg rent, paying guest, hostel fees`),
  home_upkeep: names(`
    apartment owners*, owners association, residents welfare, housing society, society maintenance,
    maintenance, plumb*, carpent*, painter, pest control`),
  insurance: names(`insurance*, premium`),
  mutual_funds: names(`mf purchase, mutual funds`),
  broadband: names(`fibernet*, internet, cable network`),
  gas: names(`gas agency, gas agencies, gas service`),
};
