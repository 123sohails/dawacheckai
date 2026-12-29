export type SupportedLang = 'en' | 'hi' | 'te' | 'ta' | 'kn' | 'ml' | 'mr' | 'bn';

export interface LanguageMeta {
  code: SupportedLang;
  bcp47: string;
  label: string;
  nativeLabel: string;
  speaker: string;
  availableInDemo: boolean;
}

export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  { code: 'en', bcp47: 'en-IN', label: 'English', nativeLabel: 'English', speaker: 'priya', availableInDemo: true },
  { code: 'hi', bcp47: 'hi-IN', label: 'Hindi', nativeLabel: 'हिन्दी', speaker: 'priya', availableInDemo: true },
  { code: 'te', bcp47: 'te-IN', label: 'Telugu', nativeLabel: 'తెలుగు', speaker: 'priya', availableInDemo: true },
  { code: 'ta', bcp47: 'ta-IN', label: 'Tamil', nativeLabel: 'தமிழ்', speaker: 'priya', availableInDemo: true },
  { code: 'kn', bcp47: 'kn-IN', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', speaker: 'priya', availableInDemo: true },
  { code: 'ml', bcp47: 'ml-IN', label: 'Malayalam', nativeLabel: 'മലയാളം', speaker: 'priya', availableInDemo: true },
  { code: 'mr', bcp47: 'mr-IN', label: 'Marathi', nativeLabel: 'मराठी', speaker: 'priya', availableInDemo: true },
  { code: 'bn', bcp47: 'bn-IN', label: 'Bengali', nativeLabel: 'বাংলা', speaker: 'priya', availableInDemo: true },
];

export function getLanguageMeta(code: string): LanguageMeta {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[0];
}

export interface MedicineTranslation {
  generalUse: string;
  simpleExplanation: string;
  importantInfo: string[];
  reminderPhrase: string;
}

export interface MedicineReferenceEntry {
  canonicalName: string;
  aliases: string[];
  drugClass: string;
  sourceName: string;
  sourceUrl: string;
  sourceNote: string;
  translations: Partial<Record<SupportedLang, MedicineTranslation>>;
}

export const TRUSTED_MEDICINE_REFERENCE: MedicineReferenceEntry[] = [
  {
    canonicalName: 'Lisinopril',
    aliases: ['lisinopril', 'zestril', 'prinivil'],
    drugClass: 'ACE inhibitor',
    sourceName: 'MedlinePlus / NHS Medicines Guide',
    sourceUrl: 'https://medlineplus.gov/druginfo/meds/a692051.html',
    sourceNote: 'General reference information — not a personal diagnosis.',
    translations: {
      en: {
        generalUse: 'Generally used to help relax blood vessels so the heart can pump blood more easily.',
        simpleExplanation:
          'Think of this medicine as a gentle helper that keeps the pipes carrying your blood relaxed and open. Doctors commonly prescribe it for high blood pressure or heart support. Only your doctor knows the exact reason it was prescribed for you.',
        importantInfo: [
          'Do not stop taking this medicine suddenly without asking your doctor.',
          'Some people feel mild dizziness when standing up quickly — rise slowly from bed or chairs.',
          'Ask your doctor or pharmacist before using potassium salt substitutes or over-the-counter pain relievers.',
        ],
        reminderPhrase: 'It is time to take your Lisinopril tablet with a glass of water, as your doctor instructed.',
      },
      hi: {
        generalUse: 'आमतौर पर रक्त वाहिकाओं को आराम देने के लिए उपयोग की जाती है ताकि हृदय आसानी से रक्त पंप कर सके।',
        simpleExplanation:
          'यह दवा शरीर की रक्त नलियों को शांत और खुला रखने में मदद करती है। डॉक्टर इसे सामान्यतः उच्च रक्तचाप या हृदय सहायता के लिए लिखते हैं। आपको यह ठीक किस कारण दी गई है, यह केवल आपके डॉक्टर जानते हैं।',
        importantInfo: [
          'अपने डॉक्टर से पूछे बिना इस दवा को अचानक बंद न करें।',
          'बिस्तर या कुर्सी से धीरे-धीरे उठें, क्योंकि कुछ लोगों को हल्का चक्कर आ सकता है।',
          'पोटैशियम वाले नमक विकल्प या दर्द की दवा लेने से पहले डॉक्टर या फार्मासिस्ट से पूछें।',
        ],
        reminderPhrase: 'अब आपके डॉक्टर के निर्देश अनुसार लिसिनोप्रिल गोली एक गिलास पानी के साथ लेने का समय है।',
      },
      te: {
        generalUse: 'రక్తనాళాలను సడలించి, గుండె రక్తాన్ని సులభంగా పంపింగ్ చేయడానికి సాధారణంగా ఉపయోగిస్తారు.',
        simpleExplanation:
          'ఈ మందు మీ రక్తనాళాలను ప్రశాంతంగా, విశాలంగా ఉంచడంలో సహాయపడుతుంది. సాధారణంగా అధిక రక్తపోటు లేదా గుండె ఆరోగ్యం కోసం వైద్యులు దీనిని సూచిస్తారు. మీకు దీనిని ఎందుకు ఇచ్చారో మీ వైద్యుడికే ఖచ్చితంగా తెలుస్తుంది.',
        importantInfo: [
          'మీ వైద్యుడిని అడగకుండా ఈ మందును అకస్మాత్తుగా ఆపకండి.',
          'కూర్చున్న స్థలం లేదా మంచం నుండి మెల్లగా లేవండి; కొందరికి స్వల్పంగా తల తిరిగినట్లు అనిపించవచ్చు.',
          'నొప్పి మందులు లేదా ఉప్పు ప్రత్యామ్నాయాలు వాడే ముందు మీ వైద్యుడు లేదా ఫార్మసిస్ట్‌ను అడగండి.',
        ],
        reminderPhrase: 'మీ వైద్యుడు చెప్పిన విధంగా ఇప్పుడు మీ లిసినోప్రిల్ మాత్రను ఒక గ్లాసు నీటితో వేసుకునే సమయం అయింది.',
      },
    },
  },
  {
    canonicalName: 'Atorvastatin',
    aliases: ['atorvastatin', 'lipitor', 'atorva'],
    drugClass: 'Statin',
    sourceName: 'MedlinePlus / NHS Medicines Guide',
    sourceUrl: 'https://medlineplus.gov/druginfo/meds/a600045.html',
    sourceNote: 'General reference information — not a personal diagnosis.',
    translations: {
      en: {
        generalUse: 'Generally used to help lower cholesterol and certain fats in the blood.',
        simpleExplanation:
          'This medicine helps your body make less of the waxy fat (cholesterol) that can build up inside blood vessels over time. It is often taken in the evening or at bedtime, following your doctor’s written instructions.',
        importantInfo: [
          'Take it around the same time each day as advised by your doctor.',
          'Tell your doctor if you notice unusual muscle aches, weakness, or dark urine.',
          'Avoid large amounts of grapefruit juice unless your pharmacist confirms it is safe for you.',
        ],
        reminderPhrase: 'Good evening. It is time for your Atorvastatin tablet, following your doctor’s bedtime instruction.',
      },
      hi: {
        generalUse: 'आमतौर पर रक्त में कोलेस्ट्रॉल और कुछ वसा को कम करने में मदद के लिए उपयोग की जाती है।',
        simpleExplanation:
          'यह दवा शरीर को उस अतिरिक्त चिकनाई (कोलेस्ट्रॉल) को कम करने में मदद करती है जो समय के साथ रक्त नलियों में जमा हो सकती है। इसे अक्सर डॉक्टर के निर्देशानुसार शाम या सोने से पहले लिया जाता है।',
        importantInfo: [
          'डॉक्टर की सलाह अनुसार इसे रोज़ लगभग एक ही समय पर लें।',
          'अगर मांसपेशियों में असामान्य दर्द या कमज़ोरी महसूस हो तो डॉक्टर को बताएं।',
          'फार्मासिस्ट से पूछे बिना अधिक मात्रा में अंगूर (ग्रेपफ्रूट) का जूस न पिएं।',
        ],
        reminderPhrase: 'शुभ संध्या। अब आपके डॉक्टर के निर्देशानुसार अटोर्वास्टाटिन गोली लेने का समय है।',
      },
      te: {
        generalUse: 'రక్తంలోని కొలెస్ట్రాల్ మరియు కొన్ని కొవ్వులను తగ్గించడానికి సాధారణంగా ఉపయోగిస్తారు.',
        simpleExplanation:
          'రక్తనాళాలలో పేరుకుపోయే కొవ్వును (కొలెస్ట్రాల్) తగ్గించడానికి ఈ మందు మీ శరీరానికి సహాయపడుతుంది. సాధారణంగా దీనిని సాయంత్రం లేదా నిద్రపోయే ముందు వైద్యుల సలహా ప్రకారం తీసుకుంటారు.',
        importantInfo: [
          'మీ వైద్యుడు సూచించినట్లు ప్రతిరోజూ ఒకే సమయానికి వేసుకోవడం మంచిది.',
          'కండరాల నొప్పులు లేదా బలహీనత కనిపిస్తే మీ వైద్యుడికి తెలియజేయండి.',
          'ఫార్మసిస్ట్‌ను అడగకుండా ద్రాక్ష రసం (గ్రేప్‌ఫ్రూట్ జ్యూస్) ఎక్కువగా తీసుకోకండి.',
        ],
        reminderPhrase: 'శుభ సాయంత్రం. మీ వైద్యుడు సూచించిన విధంగా ఇప్పుడు మీ అటోర్వాస్టాటిన్ మాత్ర వేసుకునే సమయం అయింది.',
      },
    },
  },
  {
    canonicalName: 'Metformin ER',
    aliases: ['metformin', 'metformin er', 'glucophage', 'glycomet'],
    drugClass: 'Biguanide',
    sourceName: 'MedlinePlus / NHS Medicines Guide',
    sourceUrl: 'https://medlineplus.gov/druginfo/meds/a696005.html',
    sourceNote: 'General reference information — not a personal diagnosis.',
    translations: {
      en: {
        generalUse: 'Generally used to help keep blood sugar levels steadier, commonly alongside healthy meals and daily routine.',
        simpleExplanation:
          'This medicine helps your body handle sugar from food more calmly and reduces extra sugar released by the liver. Extended-release (ER) tablets are made to be swallowed whole and are usually taken with food to keep your stomach comfortable.',
        importantInfo: [
          'Swallow extended-release tablets whole — do not crush or chew them unless a pharmacist tells you to.',
          'Taking it with a meal helps reduce mild stomach upset.',
          'Never adjust or skip doses without checking with your doctor or pharmacist.',
        ],
        reminderPhrase: 'It is time to take your Metformin extended-release tablet whole with your meal and a glass of water.',
      },
      hi: {
        generalUse: 'आमतौर पर भोजन और दिनचर्या के साथ रक्त शर्करा (ब्लड शुगर) को संतुलित रखने में मदद के लिए उपयोग की जाती है।',
        simpleExplanation:
          'यह दवा आपके शरीर को भोजन से मिलने वाली शर्करा को बेहतर ढंग से संभालने में मदद करती है। एक्सटेंडेड-रिलीज़ (ER) गोली को चबाने या तोड़ने के बजाय साबुत निगलना चाहिए और आमतौर पर पेट की सुविधा के लिए भोजन के साथ लिया जाता है।',
        importantInfo: [
          'ER गोली को साबुत निगलें — फार्मासिस्ट के कहे बिना इसे चबाएं या पीसें नहीं।',
          'भोजन के साथ लेने से पेट की हल्की परेशानी कम होती है।',
          'डॉक्टर या फार्मासिस्ट से पूछे बिना खुराक न बदलें या छोड़ें नहीं।',
        ],
        reminderPhrase: 'अब आपके भोजन के साथ मेटफॉर्मिन ER गोली पानी के साथ साबुत निगलने का समय है।',
      },
      te: {
        generalUse: 'రక్తంలోని చక్కెర స్థాయిలను స్థిరంగా ఉంచడంలో సహాయపడటానికి సాధారణంగా ఉపయోగిస్తారు.',
        simpleExplanation:
          'భోజనం నుండి వచ్చే చక్కెరను మీ శరీరం సమతుల్యంగా వినియోగించుకోవడానికి ఈ మందు సహాయపడుతుంది. ఎక్స్‌టెండెడ్-రిలీజ్ (ER) మాత్రను నమలకుండా పూర్తిగా మింగాలి. కడుపుకు సౌకర్యంగా ఉండటానికి సాధారణంగా భోజనంతో తీసుకుంటారు.',
        importantInfo: [
          'మాత్రను నమలకుండా లేదా విరవకుండా నీటితో పూర్తిగా మింగండి.',
          'భోజనంతో పాటు తీసుకోవడం వల్ల కడుపు అసౌకర్యం తగ్గుతుంది.',
          'మీ వైద్యుడిని సంప్రదించకుండా మోతాదును మార్చకండి లేదా ఆపకండి.',
        ],
        reminderPhrase: 'మీ భోజనంతో పాటు మెట్‌ఫార్మిన్ ER మాత్రను నీటితో పూర్తిగా మింగే సమయం అయింది.',
      },
    },
  },
  {
    canonicalName: 'Amoxicillin',
    aliases: ['amoxicillin', 'mox', 'novamox'],
    drugClass: 'Penicillin antibiotic',
    sourceName: 'MedlinePlus / NHS Medicines Guide',
    sourceUrl: 'https://medlineplus.gov/druginfo/meds/a685001.html',
    sourceNote: 'General reference information — not a personal diagnosis.',
    translations: {
      en: {
        generalUse: 'Generally used as an antibiotic to help the body fight certain bacterial infections.',
        simpleExplanation:
          'Antibiotics like Amoxicillin help clear bacteria that can cause certain infections. They do not treat viral illnesses like the common cold. Follow the exact number of days your doctor prescribed.',
        importantInfo: [
          'Complete the prescribed course unless your doctor tells you to stop.',
          'Tell your doctor right away if you have any rash, itching, or trouble breathing (possible allergy).',
          'Taking it with food or water can help settle your stomach.',
        ],
        reminderPhrase: 'It is time to take your Amoxicillin capsule with water, as prescribed by your doctor.',
      },
      hi: {
        generalUse: 'कुछ बैक्टीरियल संक्रमणों से लड़ने में शरीर की मदद करने वाला एंटीबायोटिक।',
        simpleExplanation:
          'अमोक्सिसिलिन जैसे एंटीबायोटिक बैक्टीरिया से होने वाले कुछ संक्रमणों को कम करने में मदद करते हैं। ये सामान्य जुकाम जैसी वायरल बीमारियों पर असर नहीं करते। डॉक्टर द्वारा बताए गए पूरे दिन इसका कोर्स पूरा करें।',
        importantInfo: [
          'डॉक्टर जब तक रोकने को न कहें, निर्धारित पूरा कोर्स करें।',
          'अगर त्वचा पर दाने, खुजली या सांस लेने में तकलीफ हो तो तुरंत डॉक्टर को बताएं।',
          'भोजन या पानी के साथ लेने से पेट आरामदायक रह सकता है।',
        ],
        reminderPhrase: 'अब डॉक्टर के निर्देशानुसार अमोक्सिसिलिन कैप्सूल पानी के साथ लेने का समय है।',
      },
      te: {
        generalUse: 'కొన్ని బాక్టీరియల్ ఇన్ఫెక్షన్లతో పోరాడటానికి శరీరానికి సహాయపడే యాంటీబయాటిక్ మందు.',
        simpleExplanation:
          'అమోక్సిసిలిన్ వంటి యాంటీబయాటిక్స్ బాక్టీరియా వల్ల వచ్చే ఇన్ఫెక్షన్లను తగ్గించడానికి సహాయపడతాయి. సాధారణ జలుబు వంటి వైరల్ సమస్యలకు ఇవి పనిచేయవు. వైద్యుడు చెప్పినన్ని రోజులు పూర్తిగా వాడాలి.',
        importantInfo: [
          'వైద్యుడు ఆపమని చెప్పేవరకు సూచించిన కోర్సును పూర్తి చేయండి.',
          'చర్మంపై దద్దుర్లు, దురద లేదా శ్వాస తీసుకోవడంలో ఇబ్బంది ఉంటే వెంటనే వైద్యుడిని సంప్రదించండి.',
          'కడుపుకు సౌకర్యంగా ఉండటానికి భోజనంతో లేదా నీటితో తీసుకోవచ్చు.',
        ],
        reminderPhrase: 'మీ వైద్యుడు సూచించిన విధంగా ఇప్పుడు మీ అమోక్సిసిలిన్ క్యాప్సూల్ వేసుకునే సమయం అయింది.',
      },
    },
  },
  {
    canonicalName: 'Ibuprofen',
    aliases: ['ibuprofen', 'brufen', 'advil', 'motrin'],
    drugClass: 'Non-steroidal anti-inflammatory drug (NSAID)',
    sourceName: 'MedlinePlus / NHS Medicines Guide',
    sourceUrl: 'https://medlineplus.gov/druginfo/meds/a682159.html',
    sourceNote: 'General reference information — not a personal diagnosis.',
    translations: {
      en: {
        generalUse: 'Generally used for temporary relief of mild-to-moderate aches, pain, swelling, or fever.',
        simpleExplanation:
          'This medicine calms chemicals in the body that cause swelling and soreness. Elderly adults should be especially careful and confirm exact timing and food instructions with their doctor or pharmacist.',
        importantInfo: [
          'Always take with food or milk to protect your stomach lining.',
          'Never take more than the maximum daily amount written by your doctor.',
          'Check with your doctor or pharmacist if you also take blood pressure, heart, kidney, or blood-thinning medicines.',
        ],
        reminderPhrase: 'If your doctor advised you to take Ibuprofen now, remember to take it with food and water.',
      },
      hi: {
        generalUse: 'हल्के से मध्यम दर्द, सूजन या बुखार से अस्थायी राहत के लिए आमतौर पर उपयोग की जाती है।',
        simpleExplanation:
          'यह दवा शरीर में दर्द और सूजन पैदा करने वाले तत्वों को शांत करती है। बुजुर्ग लोगों को विशेष सावधानी रखनी चाहिए और इसे भोजन के साथ व डॉक्टर की बताई अधिकतम सीमा के भीतर ही लेना चाहिए।',
        importantInfo: [
          'पेट की सुरक्षा के लिए हमेशा भोजन या दूध के साथ लें।',
          'डॉक्टर द्वारा लिखी अधिकतम दैनिक मात्रा से अधिक कभी न लें।',
          'यदि आप रक्तचाप, हृदय या किडनी की दवाएं लेते हैं तो पहले फार्मासिस्ट से पूछें।',
        ],
        reminderPhrase: 'यदि डॉक्टर ने सलाह दी है, तो इबुप्रोफेन गोली भोजन और पानी के साथ लें।',
      },
      te: {
        generalUse: 'నొప్పి, వాపు లేదా జ్వరం నుండి తాత్కాలిక ఉపశమనం కోసం సాధారణంగా ఉపయోగిస్తారు.',
        simpleExplanation:
          'శరీరంలో నొప్పి మరియు వాపును కలిగించే పదార్థాలను ఇది తగ్గిస్తుంది. పెద్దవారు ఈ మందును భోజనంతో తీసుకోవడం మరియు సరైన సమయాన్ని వైద్యుడితో నిర్ధారించుకోవడం చాలా ముఖ్యం.',
        importantInfo: [
          'కడుపు రక్షణ కోసం ఎల్లప్పుడూ భోజనం లేదా పాలతో కలిపి తీసుకోండి.',
          'వైద్యుడు రాసిన గరిష్ట పరిమితికి మించి ఎప్పుడూ తీసుకోకండి.',
          'మీరు రక్తపోటు, గుండె లేదా కిడ్నీ మందులు వాడుతున్నట్లయితే ఫార్మసిస్ట్‌ను అడగండి.',
        ],
        reminderPhrase: 'మీ వైద్యుడు సూచించినట్లయితే, ఐబుప్రోఫెన్ మాత్రను భోజనం తర్వాత నీటితో తీసుకోండి.',
      },
    },
  },
  {
    canonicalName: 'Loratadine',
    aliases: ['loratadine', 'claritin', 'lorfast'],
    drugClass: 'Non-drowsy antihistamine',
    sourceName: 'MedlinePlus / NHS Medicines Guide',
    sourceUrl: 'https://medlineplus.gov/druginfo/meds/a697038.html',
    sourceNote: 'General reference information — not a personal diagnosis.',
    translations: {
      en: {
        generalUse: 'Generally used to relieve common allergy symptoms such as sneezing, runny nose, or itchy eyes.',
        simpleExplanation:
          'This gentle allergy medicine blocks a body signal called histamine that causes sneezing and itching. Unlike older allergy tablets, it usually causes less sleepiness.',
        importantInfo: [
          'Follow the exact daily timing confirmed with your doctor or pharmacist.',
          'Let your doctor know if you have liver or kidney conditions before long-term use.',
        ],
        reminderPhrase: 'It is time to take your Loratadine tablet as instructed by your doctor.',
      },
      hi: {
        generalUse: 'छींक, बहती नाक या आंखों में खुजली जैसे सामान्य एलर्जी लक्षणों से राहत के लिए उपयोग की जाती है।',
        simpleExplanation:
          'यह एलर्जी की दवा शरीर में हिस्टामाइन नामक संकेत को रोकती है जिससे छींक और खुजली होती है। पुरानी एलर्जी की गोलियों की तुलना में इससे आम तौर पर कम नींद आती है।',
        importantInfo: [
          'डॉक्टर या फार्मासिस्ट से पुष्टि किए गए समय पर ही लें।',
          'यदि लिवर या किडनी से जुड़ी समस्या हो तो लंबे समय तक लेने से पहले डॉक्टर को बताएं।',
        ],
        reminderPhrase: 'अब डॉक्टर के निर्देशानुसार लोराटाडीन गोली लेने का समय है।',
      },
      te: {
        generalUse: 'తుమ్ములు, ముక్కు కారడం లేదా కళ్ల దురద వంటి అలెర్జీ లక్షణాలను తగ్గించడానికి సాధారణంగా ఉపయోగిస్తారు.',
        simpleExplanation:
          'తుమ్ములు మరియు దురదను కలిగించే హిస్టామిన్ అనే రసాయనాన్ని ఈ మందు నియంత్రిస్తుంది. ఇది సాధారణంగా ఎక్కువ మగతను కలిగించదు.',
        importantInfo: [
          'మీ వైద్యుడు లేదా ఫార్మసిస్ట్ సూచించిన సమయానికి మాత్రమే తీసుకోండి.',
          'దీర్ఘకాలం వాడే ముందు మీకు కాలేయం లేదా కిడ్నీ సమస్యలు ఉంటే వైద్యుడికి తెలియజేయండి.',
        ],
        reminderPhrase: 'మీ వైద్యుడు చెప్పిన విధంగా ఇప్పుడు మీ లోరాటాడిన్ మాత్ర వేసుకునే సమయం అయింది.',
      },
    },
  },
  {
    canonicalName: 'Amlodipine',
    aliases: ['amlodipine', 'amlong', 'norvasc', 'stamlo'],
    drugClass: 'Calcium channel blocker',
    sourceName: 'MedlinePlus / NHS Medicines Guide',
    sourceUrl: 'https://medlineplus.gov/druginfo/meds/a692044.html',
    sourceNote: 'General reference information — not a personal diagnosis.',
    translations: {
      en: {
        generalUse: 'Generally used to relax blood vessels and support healthy blood flow.',
        simpleExplanation:
          'This medicine gently widens blood vessels so blood moves more smoothly with less pressure on the heart. Your doctor decides the exact dose and reason for you.',
        importantInfo: [
          'Mild ankle swelling can happen in some people — tell your doctor if you notice it.',
          'Do not stop suddenly without consulting your doctor.',
        ],
        reminderPhrase: 'It is time to take your Amlodipine tablet with water, following your doctor’s instructions.',
      },
      hi: {
        generalUse: 'आमतौर पर रक्त वाहिकाओं को आराम देने और सुचारू रक्त प्रवाह में मदद करने के लिए उपयोग की जाती है।',
        simpleExplanation:
          'यह दवा रक्त नलियों को हल्के से फैलाती है ताकि हृदय पर कम दबाव के साथ रक्त बह सके। सही खुराक और कारण आपके डॉक्टर तय करते हैं।',
        importantInfo: [
          'कुछ लोगों में टखनों के पास हल्की सूजन आ सकती है — ऐसा दिखे तो डॉक्टर को बताएं।',
          'डॉक्टर से सलाह लिए बिना अचानक बंद न करें।',
        ],
        reminderPhrase: 'अब डॉक्टर के निर्देशानुसार अमलोडिपिन गोली पानी के साथ लेने का समय है।',
      },
      te: {
        generalUse: 'రక్తనాళాలను సడలించి రక్త ప్రసరణను సులభతరం చేయడానికి సాధారణంగా ఉపయోగిస్తారు.',
        simpleExplanation:
          'గుండెపై ఒత్తిడి తగ్గేలా ఈ మందు రక్తనాళాలను విశాలంగా ఉంచడంలో సహాయపడుతుంది. మీకు దీనిని ఎందుకు ఇచ్చారో మీ వైద్యుడికే తెలుస్తుంది.',
        importantInfo: [
          'కొందరిలో చీలమండల వద్ద స్వల్ప వాపు రావచ్చు; గమనిస్తే వైద్యుడికి చెప్పండి.',
          'వైద్యుడిని అడగకుండా అకస్మాత్తుగా ఆపకండి.',
        ],
        reminderPhrase: 'మీ వైద్యుడు చెప్పిన విధంగా ఇప్పుడు మీ అమ్లోడిపిన్ మాత్రను నీటితో వేసుకోండి.',
      },
    },
  },
];

export function lookupTrustedMedicine(name: string): MedicineReferenceEntry | null {
  const normalized = name.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  if (!normalized) return null;

  for (const entry of TRUSTED_MEDICINE_REFERENCE) {
    if (
      normalized.includes(entry.canonicalName.toLowerCase()) ||
      entry.aliases.some((alias) => normalized.includes(alias))
    ) {
      return entry;
    }
  }
  return null;
}

export function buildUnavailableResponse(medicineName: string, lang: SupportedLang) {
  const fallback: MedicineTranslation = {
    generalUse: 'Verified reference information is currently unavailable for this medicine name.',
    simpleExplanation:
      'DawaCheck never guesses medical uses. Please confirm what this medicine is for directly with your doctor or pharmacist, or check the printed leaflet inside the medicine box.',
    importantInfo: [
      'Double-check the spelling against the medicine strip or original prescription.',
      'Do not start, stop, or change a dose based on unverified information.',
    ],
    reminderPhrase: `It is time to take ${medicineName}, following the instructions written by your doctor.`,
  };

  const notices: Partial<Record<SupportedLang, MedicineTranslation>> = {
    en: fallback,
    hi: {
      generalUse: 'इस दवा के नाम के लिए सत्यापित संदर्भ जानकारी अभी उपलब्ध नहीं है।',
      simpleExplanation:
        'दवाचेक कभी भी दवा के उपयोग का अनुमान नहीं लगाता। कृपया अपने डॉक्टर या फार्मासिस्ट से पूछकर इसकी पुष्टि करें।',
      importantInfo: [
        'दवा के पत्ते या असली प्रिस्क्रिप्शन पर नाम की वर्तनी दोबारा जांच लें।',
        'असत्यापित जानकारी के आधार पर खुराक शुरू, बंद या बदलें नहीं।',
      ],
      reminderPhrase: `डॉक्टर के लिखे निर्देशों के अनुसार अब ${medicineName} लेने का समय है।`,
    },
    te: {
      generalUse: 'ఈ మందు పేరుకు సంబంధించిన ధృవీకరించబడిన సమాచారం ప్రస్తుతం అందుబాటులో లేదు.',
      simpleExplanation:
        'దవాచెక్ ఎప్పుడూ మందుల ఉపయోగాలను ఊహించదు. దయచేసి ఈ మందు ఎందుకో మీ వైద్యుడు లేదా ఫార్మసిస్ట్‌ను నేరుగా అడిగి నిర్ధారించుకోండి.',
      importantInfo: [
        'మందు స్ట్రిప్ లేదా ప్రిస్క్రిప్షన్‌లోని స్పెల్లింగ్‌ను మళ్లీ సరిచూసుకోండి.',
        'ధృవీకరించని సమాచారం ఆధారంగా మందులను మార్చకండి లేదా ఆపకండి.',
      ],
      reminderPhrase: `మీ వైద్యుడు రాసిన సూచనల ప్రకారం ఇప్పుడు ${medicineName} తీసుకునే సమయం అయింది.`,
    },
    ta: {
      generalUse: 'இந்த மருந்து பெயருக்கு சரிபார்க்கப்பட்ட குறிப்பு தகவல் தற்போது இல்லை.',
      simpleExplanation:
        'தவாசெக் எப்போதும் மருந்துகளின் பயன்பாட்டை யூகிக்காது. தயவுசெய்து உங்கள் மருத்துவர் அல்லது மருந்தாளரிடம் நேரடியாகக் கேட்டு உறுதிசெய்யவும்.',
      importantInfo: [
        'மருந்து அட்டை அல்லது மருந்துச்சீட்டில் உள்ள பெயரை மீண்டும் சரிபார்க்கவும்.',
        'சரிபார்க்கப்படாத தகவலின் அடிப்படையில் மருந்தை மாற்றவோ நிறுத்தவோ வேண்டாம்.',
      ],
      reminderPhrase: `உங்கள் மருத்துவரின் அறிவுறுத்தலின்படி இப்போது ${medicineName} எடுக்கும் நேரம்.`,
    },
    kn: {
      generalUse: 'ಈ ಔಷಧಿಯ ಹೆಸರಿಗೆ ದೃಢೀಕರಿಸಿದ ಉಲ್ಲೇಖ ಮಾಹಿತಿ ಪ್ರಸ್ತುತ ಲಭ್ಯವಿಲ್ಲ.',
      simpleExplanation:
        'ದವಾಚೆಕ್ ಎಂದಿಗೂ ಔಷಧಿಯ ಬಳಕೆಯನ್ನು ಊಹಿಸುವುದಿಲ್ಲ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ವೈದ್ಯರು ಅಥವಾ ಫಾರ್ಮಸಿಸ್ಟ್‌ರನ್ನು ನೇರವಾಗಿ ಕೇಳಿ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.',
      importantInfo: [
        'ಔಷಧಿಯ ಸ್ಟ್ರಿಪ್ ಅಥವಾ ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್‌ನಲ್ಲಿರುವ ಹೆಸರನ್ನು ಮತ್ತೊಮ್ಮೆ ಪರಿಶೀಲಿಸಿ.',
        'ದೃಢೀಕರಿಸದ ಮಾಹಿತಿಯ ಆಧಾರದ ಮೇಲೆ ಡೋಸ್ ಬದಲಾಯಿಸಬೇಡಿ ಅಥವಾ ನಿಲ್ಲಿಸಬೇಡಿ.',
      ],
      reminderPhrase: `ನಿಮ್ಮ ವೈದ್ಯರ ಸೂಚನೆಯಂತೆ ಈಗ ${medicineName} ತೆಗೆದುಕೊಳ್ಳುವ ಸಮಯವಾಗಿದೆ.`,
    },
    ml: {
      generalUse: 'ഈ മരുന്നിന്റെ പേരിന് സ്ഥിരീകരിച്ച റഫറൻസ് വിവരങ്ങൾ ഇപ്പോൾ ലഭ്യമല്ല.',
      simpleExplanation:
        'ദവാചെക്ക് ഒരിക്കലും മരുന്നിന്റെ ഉപയോഗം ഊഹിക്കുന്നില്ല. ദയവായി നിങ്ങളുടെ ഡോക്ടറോടോ ഫാർമസിസ്റ്റിനോടോ നേരിട്ട് ചോദിച്ച് ഉറപ്പാക്കുക.',
      importantInfo: [
        'മരുന്ന് സ്ട്രിപ്പിലെയോ പ്രിസ്ക്രിപ്ഷനിലെയോ പേര് വീണ്ടും പരിശോധിക്കുക.',
        'സ്ഥിരീകരിക്കാത്ത വിവരങ്ങളുടെ അടിസ്ഥാനത്തിൽ മരുന്ന് മാറ്റുകയോ നിർത്തുകയോ ചെയ്യരുത്.',
      ],
      reminderPhrase: `നിങ്ങളുടെ ഡോക്ടറുടെ നിർദ്ദേശപ്രകാരം ഇപ്പോൾ ${medicineName} കഴിക്കേണ്ട സമയമായി.`,
    },
    mr: {
      generalUse: 'या औषधाच्या नावासाठी पडताळलेली संदर्भ माहिती सध्या उपलब्ध नाही.',
      simpleExplanation:
        'दवाचेक कधीही औषधाच्या वापराचा अंदाज लावत नाही. कृपया तुमच्या डॉक्टर किंवा फार्मासिस्टना थेट विचारून खात्री करा.',
      importantInfo: [
        'औषधाच्या पट्टीवर किंवा प्रिस्क्रिप्शनवर नावाची शुद्धलेखन पुन्हा तपासा.',
        'अप्रमाणित माहितीच्या आधारे औषध सुरू, बंद किंवा बदलू नका.',
      ],
      reminderPhrase: `तुमच्या डॉक्टरांच्या सूचनेनुसार आता ${medicineName} घेण्याची वेळ झाली आहे.`,
    },
    bn: {
      generalUse: 'এই ওষুধের নামের জন্য যাচাইকৃত তথ্য বর্তমানে উপলব্ধ নেই।',
      simpleExplanation:
        'দাওয়াচেক কখনোই ওষুধের ব্যবহার অনুমান করে না। অনুগ্রহ করে সরাসরি আপনার ডাক্তার বা ফার্মাসিস্টের কাছ থেকে নিশ্চিত হন।',
      importantInfo: [
        'ওষুধের স্ট্রিপ বা প্রেসক্রিপশনে নামের বানানটি পুনরায় যাচাই করুন।',
        'অযাচাইকৃত তথ্যের ভিত্তিতে ওষুধ শুরু, বন্ধ বা পরিবর্তন করবেন না।',
      ],
      reminderPhrase: `আপনার ডাক্তারের নির্দেশ অনুযায়ী এখন ${medicineName} নেওয়ার সময় হয়েছে।`,
    },
  };

  const chosen = notices[lang] ?? fallback;
  return {
    available: false,
    drugClass: 'Unverified in reference library',
    sourceName: 'DawaCheck Safety Gate',
    sourceUrl: '',
    sourceNote: 'No matching entry found in trusted references. Please consult a doctor or pharmacist.',
    ...chosen,
  };
}
