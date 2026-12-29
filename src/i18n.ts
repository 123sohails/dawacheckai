import type { SupportedLang } from './types';

export interface UiStrings {
  tagline: string;
  nav: {
    dashboard: string;
    upload: string;
    verify: string;
    medicines: string;
    ask: string;
    reminders: string;
    history: string;
    caregivers: string;
    settings: string;
  };
  actions: {
    getStarted: string;
    uploadPrescription: string;
    askMedicine: string;
    listen: string;
    stopAudio: string;
    taken: string;
    notTaken: string;
    verifyNow: string;
    saveChanges: string;
    createReminders: string;
    trySample: string;
  };
  dashboard: {
    morning: string;
    afternoon: string;
    evening: string;
    todaySchedule: string;
    nextReminder: string;
    scheduledToday: string;
    takenToday: string;
    pendingToday: string;
    weeklyAdherence: string;
    needsVerification: string;
  };
  medicines: {
    generalUseTitle: string;
    simpleTitle: string;
    importantTitle: string;
    doctorInstructionsTitle: string;
    whyPrescribedTitle: string;
    whyPrescribedBody: string;
    safetyDisclaimer: string;
  };
  reminders: {
    upcoming: string;
    completed: string;
    addReminder: string;
    voiceConfirm: string;
  };
  ask: {
    title: string;
    subtitle: string;
    placeholder: string;
    send: string;
    speak: string;
    stopRecording: string;
  };
}

const EN: UiStrings = {
  tagline: 'Understand Your Medicines. In Your Language.',
  nav: {
    dashboard: 'Today',
    upload: 'Upload',
    verify: 'Verify',
    medicines: 'Medicines',
    ask: 'Ask',
    reminders: 'Reminders',
    history: 'History',
    caregivers: 'Family',
    settings: 'Settings',
  },
  actions: {
    getStarted: 'Get Started',
    uploadPrescription: 'Upload Prescription',
    askMedicine: 'Ask about a medicine',
    listen: 'Listen',
    stopAudio: 'Stop',
    taken: 'Taken',
    notTaken: 'Not Taken',
    verifyNow: 'Verify Prescription',
    saveChanges: 'Save Changes',
    createReminders: 'Create Reminders',
    trySample: 'Use Sample',
  },
  dashboard: {
    morning: 'Good morning',
    afternoon: 'Good afternoon',
    evening: 'Good evening',
    todaySchedule: 'Today’s schedule',
    nextReminder: 'Next upcoming dose',
    scheduledToday: 'Scheduled today',
    takenToday: 'Taken',
    pendingToday: 'Pending',
    weeklyAdherence: '7-day adherence',
    needsVerification: 'prescription needs your review before reminders can be created.',
  },
  medicines: {
    generalUseTitle: 'What is it generally used for?',
    simpleTitle: 'In simple words',
    importantTitle: 'Important safety notes',
    doctorInstructionsTitle: 'Your prescription instructions',
    whyPrescribedTitle: 'Why was it prescribed to me?',
    whyPrescribedBody:
      'DawaCheck cannot determine the individual doctor’s reason from the medicine name alone. Please ask your doctor or pharmacist.',
    safetyDisclaimer:
      'General medicine information explains what a medicine is commonly used for. Only your doctor knows the exact reason it was prescribed for you. Never change or stop a medicine without asking your doctor or pharmacist.',
  },
  reminders: {
    upcoming: 'Upcoming reminders',
    completed: 'Logged today',
    addReminder: 'Add reminder from verified prescription',
    voiceConfirm: 'Speak confirmation',
  },
  ask: {
    title: 'Talk to DawaCheck',
    subtitle:
      'Speak or type in English, Hindi, Telugu, Tamil, Kannada, Malayalam, Marathi, or Bengali. Check your schedule, understand medicines from trusted sources, prepare reminders, mark doses, or update a caregiver — always with your confirmation.',
    placeholder: 'Ask about your schedule, a medicine, or say “Remind me in 10 minutes”',
    send: 'Send',
    speak: 'Tap to speak',
    stopRecording: 'Stop & send',
  },
};

const HI: UiStrings = {
  tagline: 'अपनी दवाइयों को समझें। अपनी भाषा में।',
  nav: {
    dashboard: 'आज',
    upload: 'अपलोड',
    verify: 'सत्यापन',
    medicines: 'दवाइयाँ',
    ask: 'पूछें',
    reminders: 'रिमाइंडर',
    history: 'इतिहास',
    caregivers: 'परिवार',
    settings: 'सेटिंग्स',
  },
  actions: {
    getStarted: 'शुरू करें',
    uploadPrescription: 'प्रिस्क्रिप्शन अपलोड करें',
    askMedicine: 'दवा के बारे में पूछें',
    listen: 'सुनें',
    stopAudio: 'रोकें',
    taken: 'ले ली',
    notTaken: 'नहीं ली',
    verifyNow: 'प्रिस्क्रिप्शन सत्यापित करें',
    saveChanges: 'बदलाव सहेजें',
    createReminders: 'रिमाइंडर बनाएं',
    trySample: 'नमूना देखें',
  },
  dashboard: {
    morning: 'सुप्रभात',
    afternoon: 'नमस्कार',
    evening: 'शुभ संध्या',
    todaySchedule: 'आज का समय-सारणी',
    nextReminder: 'अगली खुराक',
    scheduledToday: 'आज निर्धारित',
    takenToday: 'ली गई',
    pendingToday: 'बाकी',
    weeklyAdherence: '7-दिन का पालन',
    needsVerification: 'प्रिस्क्रिप्शन रिमाइंडर बनाने से पहले आपकी जांच चाहता है।',
  },
  medicines: {
    generalUseTitle: 'इसका सामान्यतः क्या उपयोग होता है?',
    simpleTitle: 'आसान शब्दों में',
    importantTitle: 'महत्वपूर्ण सुरक्षा बातें',
    doctorInstructionsTitle: 'आपके प्रिस्क्रिप्शन के निर्देश',
    whyPrescribedTitle: 'यह मुझे क्यों दी गई थी?',
    whyPrescribedBody:
      'दवाचेक केवल दवा के नाम से डॉक्टर का व्यक्तिगत कारण नहीं बता सकता। कृपया अपने डॉक्टर या फार्मासिस्ट से पूछें।',
    safetyDisclaimer:
      'सामान्य जानकारी केवल यह बताती है कि दवा आमतौर पर किसलिए उपयोग होती है। आपके डॉक्टर ही सही कारण जानते हैं। डॉक्टर से पूछे बिना दवा न बदलें या बंद न करें।',
  },
  reminders: {
    upcoming: 'आने वाले रिमाइंडर',
    completed: 'आज दर्ज की गई',
    addReminder: 'सत्यापित प्रिस्क्रिप्शन से रिमाइंडर जोड़ें',
    voiceConfirm: 'बोलकर पुष्टि करें',
  },
  ask: {
    title: 'दवाचेक से बात करें',
    subtitle:
      'अपनी चुनी भाषा में बोलकर या लिखकर आज का शेड्यूल देखें, दवा समझें, रिमाइंडर तैयार करें, खुराक दर्ज करें या परिवार को संदेश भेजें — हर बदलाव से पहले आपकी पुष्टि ली जाती है।',
    placeholder: 'पूछें या बोलें (जैसे: 10 मिनट बाद रिमाइंडर सेट करो)',
    send: 'भेजें',
    speak: 'बोलने के लिए दबाएं',
    stopRecording: 'रोकें और भेजें',
  },
};

const TE: UiStrings = {
  tagline: 'మీ మందులను అర్థం చేసుకోండి. మీ భాషలో.',
  nav: {
    dashboard: 'ఈరోజు',
    upload: 'అప్‌లోడ్',
    verify: 'తనిఖీ',
    medicines: 'మందులు',
    ask: 'అడగండి',
    reminders: 'రిమైండర్లు',
    history: 'చరిత్ర',
    caregivers: 'కుటుంబం',
    settings: 'సెట్టింగ్స్',
  },
  actions: {
    getStarted: 'ప్రారంభించండి',
    uploadPrescription: 'ప్రిస్క్రిప్షన్ అప్‌లోడ్',
    askMedicine: 'మందు గురించి అడగండి',
    listen: 'వినండి',
    stopAudio: 'ఆపండి',
    taken: 'వేసుకున్నాను',
    notTaken: 'వేసుకోలేదు',
    verifyNow: 'ప్రిస్క్రిప్షన్ నిర్ధారించండి',
    saveChanges: 'మార్పులు సేవ్ చేయండి',
    createReminders: 'రిమైండర్లు సృష్టించండి',
    trySample: 'నమూనా ఉపయోగించండి',
  },
  dashboard: {
    morning: 'శుభోదయం',
    afternoon: 'శుభ మధ్యాహ్నం',
    evening: 'శుభ సాయంత్రం',
    todaySchedule: 'ఈరోజు మందుల సమయాలు',
    nextReminder: 'తదుపరి మందు సమయం',
    scheduledToday: 'ఈరోజు మొత్తం',
    takenToday: 'వేసుకున్నవి',
    pendingToday: 'మిగిలినవి',
    weeklyAdherence: '7 రోజుల క్రమం',
    needsVerification: 'ప్రిస్క్రిప్షన్‌ను రిమైండర్ల ముందు మీరు తనిఖీ చేయాలి.',
  },
  medicines: {
    generalUseTitle: 'ఇది సాధారణంగా ఎందుకు ఉపయోగిస్తారు?',
    simpleTitle: 'సులభమైన భాషలో',
    importantTitle: 'ముఖ్యమైన జాగ్రత్తలు',
    doctorInstructionsTitle: 'మీ వైద్యుడి సూచనలు',
    whyPrescribedTitle: 'ఇది నాకు ఎందుకు రాశారు?',
    whyPrescribedBody:
      'మందు పేరు ద్వారా మీ వైద్యుడు మీకు ప్రత్యేకంగా ఎందుకు రాశారో దవాచెక్ చెప్పలేదు. దయచేసి మీ వైద్యుడు లేదా ఫార్మసిస్ట్‌ను అడగండి.',
    safetyDisclaimer:
      'ఈ సాధారణ సమాచారం మందు సాధారణంగా ఎందుకు వాడతారో మాత్రమే చెబుతుంది. మీకు ఎందుకు రాశారో మీ వైద్యుడికే తెలుస్తుంది. వైద్యుడిని అడగకుండా మందులను మార్చకండి లేదా ఆపకండి.',
  },
  reminders: {
    upcoming: 'రాబోయే రిమైండర్లు',
    completed: 'ఈరోజు నమోదు చేసినవి',
    addReminder: 'నిర్ధారించిన ప్రిస్క్రిప్షన్ నుండి రిమైండర్ జోడించండి',
    voiceConfirm: 'మాట్లాడి నిర్ధారించండి',
  },
  ask: {
    title: 'దవాచెక్‌తో మాట్లాడండి',
    subtitle:
      'మీ భాషలో మాట్లాడి లేదా టైప్ చేసి ఈరోజు మందుల సమయాలు చూడండి, మందుల గురించి తెలుసుకోండి, రిమైండర్ సిద్ధం చేయండి, డోస్ నమోదు చేయండి లేదా కుటుంబానికి సందేశం పంపండి — ప్రతి చర్యకు ముందు మీ నిర్ధారణ తీసుకుంటాము.',
    placeholder: 'అడగండి లేదా టైప్ చేయండి (ఉదా: 10 నిమిషాల్లో రిమైండర్ సెట్ చేయండి)',
    send: 'పంపండి',
    speak: 'మాట్లాడటానికి నొక్కండి',
    stopRecording: 'ఆపి పంపండి',
  },
};

const TA: UiStrings = {
  tagline: 'உங்கள் மருந்துகளைப் புரிந்துகொள்ளுங்கள். உங்கள் மொழியில்.',
  nav: {
    dashboard: 'இன்று',
    upload: 'பதிவேற்றம்',
    verify: 'சரிபார்',
    medicines: 'மருந்துகள்',
    ask: 'கேளுங்கள்',
    reminders: 'நினைவூட்டல்',
    history: 'வரலாறு',
    caregivers: 'குடும்பம்',
    settings: 'அமைப்புகள்',
  },
  actions: {
    getStarted: 'தொடங்கவும்',
    uploadPrescription: 'மருந்துச்சீட்டைப் பதிவேற்றவும்',
    askMedicine: 'மருந்து பற்றி கேளுங்கள்',
    listen: 'கேட்கவும்',
    stopAudio: 'நிறுத்து',
    taken: 'எடுத்தேன்',
    notTaken: 'எடுக்கவில்லை',
    verifyNow: 'மருந்துச்சீட்டைச் சரிபார்க்கவும்',
    saveChanges: 'மாற்றங்களைச் சேமி',
    createReminders: 'நினைவூட்டல்களை உருவாக்கு',
    trySample: 'மாதிரியைப் பயன்படுத்து',
  },
  dashboard: {
    morning: 'காலை வணக்கம்',
    afternoon: 'மதிய வணக்கம்',
    evening: 'மாலை வணக்கம்',
    todaySchedule: 'இன்றைய மருந்து அட்டவணை',
    nextReminder: 'அடுத்த மருந்து நேரம்',
    scheduledToday: 'இன்று நிர்ணயிக்கப்பட்டது',
    takenToday: 'எடுத்தவை',
    pendingToday: 'மீதமுள்ளவை',
    weeklyAdherence: '7 நாள் ஒழுங்கு',
    needsVerification: 'மருந்துச்சீட்டை நினைவூட்டலுக்கு முன் சரிபார்க்க வேண்டும்.',
  },
  medicines: {
    generalUseTitle: 'இது பொதுவாக எதற்குப் பயன்படுகிறது?',
    simpleTitle: 'எளிய மொழியில்',
    importantTitle: 'முக்கிய பாதுகாப்புக் குறிப்புகள்',
    doctorInstructionsTitle: 'உங்கள் மருத்துவரின் அறிவுறுத்தல்கள்',
    whyPrescribedTitle: 'இது எனக்கு ஏன் வழங்கப்பட்டது?',
    whyPrescribedBody:
      'மருந்தின் பெயரை மட்டுமே கொண்டு உங்கள் மருத்துவர் ஏன் பரிந்துரைத்தார் என்பதை தவாசெக் சொல்ல முடியாது. தயவுசெய்து உங்கள் மருத்துவர் அல்லது மருந்தாளரிடம் கேளுங்கள்.',
    safetyDisclaimer:
      'பொதுவான மருந்துத் தகவல் அதன் வழக்கமான பயன்பாட்டை மட்டுமே விளக்குகிறது. மருத்துவர் கேட்காமல் மருந்தை மாற்றவோ நிறுத்தவோ வேண்டாம்.',
  },
  reminders: {
    upcoming: 'வரவிருக்கும் நினைவூட்டல்கள்',
    completed: 'இன்று பதிவு செய்யப்பட்டவை',
    addReminder: 'சரிபார்க்கப்பட்ட மருந்திலிருந்து நினைவூட்டல் சேர்க்கவும்',
    voiceConfirm: 'பேசி உறுதிப்படுத்தவும்',
  },
  ask: {
    title: 'தவாசெக்குடன் பேசுங்கள்',
    subtitle:
      'உங்கள் மொழியில் பேசி அல்லது தட்டச்சு செய்து இன்றைய அட்டவணையைப் பார்க்கவும், மருந்துகளைப் புரிந்துகொள்ளவும், நினைவூட்டல் அமைக்கவும் அல்லது குடும்பத்தினருக்குத் தெரிவிக்கவும் — எப்போதும் உங்கள் உறுதிப்படுத்தலுடன்.',
    placeholder: 'கேளுங்கள் (எ.கா: 10 நிமிடங்களில் நினைவூட்டு)',
    send: 'அனுப்பு',
    speak: 'பேசத் தட்டவும்',
    stopRecording: 'நிறுத்தி அனுப்பு',
  },
};

const KN: UiStrings = {
  tagline: 'ನಿಮ್ಮ ಔಷಧಿಗಳನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಿ. ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ.',
  nav: {
    dashboard: 'ಇಂದು',
    upload: 'ಅಪ್‌ಲೋಡ್',
    verify: 'ಪರಿಶೀಲನೆ',
    medicines: 'ಔಷಧಿಗಳು',
    ask: 'ಕೇಳಿ',
    reminders: 'ಜ್ಞಾಪನೆಗಳು',
    history: 'ಇತಿಹಾಸ',
    caregivers: 'ಕುಟುಂಬ',
    settings: 'ಸೆಟ್ಟಿಂಗ್‌ಗಳು',
  },
  actions: {
    getStarted: 'ಪ್ರಾರಂಭಿಸಿ',
    uploadPrescription: 'ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ',
    askMedicine: 'ಔಷಧಿಯ ಬಗ್ಗೆ ಕೇಳಿ',
    listen: 'ಆಲಿಸಿ',
    stopAudio: 'ನಿಲ್ಲಿಸಿ',
    taken: 'ತೆಗೆದುಕೊಂಡಿದ್ದೇನೆ',
    notTaken: 'ತೆಗೆದುಕೊಂಡಿಲ್ಲ',
    verifyNow: 'ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್ ದೃಢೀಕರಿಸಿ',
    saveChanges: 'ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಿ',
    createReminders: 'ಜ್ಞಾಪನೆಗಳನ್ನು ರಚಿಸಿ',
    trySample: 'ಮಾದರಿ ಬಳಸಿ',
  },
  dashboard: {
    morning: 'ಶುಭೋದಯ',
    afternoon: 'ಶುಭ ಮಧ್ಯಾಹ್ನ',
    evening: 'ಶುಭ ಸಂಜೆ',
    todaySchedule: 'ಇಂದಿನ ವೇಳಾಪಟ್ಟಿ',
    nextReminder: 'ಮುಂದಿನ ಔಷಧಿ ಸಮಯ',
    scheduledToday: 'ಇಂದು ನಿಗದಿತ',
    takenToday: 'ತೆಗೆದುಕೊಂಡವು',
    pendingToday: 'ಬಾಕಿ ಇರುವವು',
    weeklyAdherence: '7 ದಿನಗಳ ಪಾಲನೆ',
    needsVerification: 'ಜ್ಞಾಪನೆಗಳ ಮೊದಲು ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್ ಪರಿಶೀಲಿಸಬೇಕು.',
  },
  medicines: {
    generalUseTitle: 'ಇದನ್ನು ಸಾಮಾನ್ಯವಾಗಿ ಏಕೆ ಬಳಸುತ್ತಾರೆ?',
    simpleTitle: 'ಸರಳ ಭಾಷೆಯಲ್ಲಿ',
    importantTitle: 'ಮುಖ್ಯ ಸುರಕ್ಷತಾ ಸೂಚನೆಗಳು',
    doctorInstructionsTitle: 'ನಿಮ್ಮ ವೈದ್ಯರ ಸೂಚನೆಗಳು',
    whyPrescribedTitle: 'ಇದನ್ನು ನನಗೆ ಏಕೆ ಬರೆದರು?',
    whyPrescribedBody:
      'ಔಷಧಿಯ ಹೆಸರಿನಿಂದಲೇ ನಿಮ್ಮ ವೈದ್ಯರು ನಿಮಗೆ ಏಕೆ ಬರೆದರು ಎಂಬುದನ್ನು ದವಾಚೆಕ್ ಹೇಳಲಾರದು. ದಯವಿಟ್ಟು ನಿಮ್ಮ ವೈದ್ಯರು ಅಥವಾ ಫಾರ್ಮಸಿಸ್ಟ್‌ರನ್ನು ಕೇಳಿ.',
    safetyDisclaimer:
      'ಸಾಮಾನ್ಯ ಮಾಹಿತಿ ಕೇವಲ ಔಷಧಿಯ ಸಾಮಾನ್ಯ ಬಳಕೆಯನ್ನು ತಿಳಿಸುತ್ತದೆ. ವೈದ್ಯರ ಸಲಹೆಯಿಲ್ಲದೆ ಔಷಧಿಯನ್ನು ಬದಲಾಯಿಸಬೇಡಿ ಅಥವಾ ನಿಲ್ಲಿಸಬೇಡಿ.',
  },
  reminders: {
    upcoming: 'ಮುಂಬರುವ ಜ್ಞಾಪನೆಗಳು',
    completed: 'ಇಂದು ದಾಖಲಾದವು',
    addReminder: 'ದೃಢೀಕರಿಸಿದ ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್‌ನಿಂದ ಜ್ಞಾಪನೆ ಸೇರಿಸಿ',
    voiceConfirm: 'ಮಾತನಾಡಿ ದೃಢೀಕರಿಸಿ',
  },
  ask: {
    title: 'ದವಾಚೆಕ್ ಜೊತೆ ಮಾತನಾಡಿ',
    subtitle:
      'ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ಮಾತನಾಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ ಇಂದಿನ ವೇಳಾಪಟ್ಟಿ ನೋಡಿ, ಔಷಧಿಗಳನ್ನು ತಿಳಿಯಿರಿ, ಜ್ಞಾಪನೆ ಸಿದ್ಧಪಡಿಸಿ ಅಥವಾ ಕುಟುಂಬಕ್ಕೆ ಸಂದೇಶ ಕಳುಹಿಸಿ — ಪ್ರತಿ ಬಾರಿ ನಿಮ್ಮ ದೃಢೀಕರಣದೊಂದಿಗೆ.',
    placeholder: 'ಕೇಳಿ (ಉದಾ: 10 ನಿಮಿಷಗಳಲ್ಲಿ ಜ್ಞಾಪಿಸಿ)',
    send: 'ಕಳುಹಿಸಿ',
    speak: 'ಮಾತನಾಡಲು ಒತ್ತಿ',
    stopRecording: 'ನಿಲ್ಲಿಸಿ ಕಳುಹಿಸಿ',
  },
};

const ML: UiStrings = {
  tagline: 'നിങ്ങളുടെ മരുന്നുകൾ മനസ്സിലാക്കുക. നിങ്ങളുടെ ഭാഷയിൽ.',
  nav: {
    dashboard: 'ഇന്ന്',
    upload: 'അപ്‌ലോഡ്',
    verify: 'പരിശോധന',
    medicines: 'മരുന്നുകൾ',
    ask: 'ചോദിക്കുക',
    reminders: 'ഓർമ്മപ്പെടുത്തൽ',
    history: 'ചരിത്രം',
    caregivers: 'കുടുംബം',
    settings: 'ക്രമീകരണം',
  },
  actions: {
    getStarted: 'ആരംഭിക്കുക',
    uploadPrescription: 'പ്രിസ്ക്രിപ്ഷൻ അപ്‌ലോഡ് ചെയ്യുക',
    askMedicine: 'മരുന്നിനെക്കുറിച്ച് ചോദിക്കുക',
    listen: 'കേൾക്കുക',
    stopAudio: 'നിർത്തുക',
    taken: 'കഴിച്ചു',
    notTaken: 'കഴിച്ചില്ല',
    verifyNow: 'പ്രിസ്ക്രിപ്ഷൻ ഉറപ്പാക്കുക',
    saveChanges: 'മാറ്റങ്ങൾ സംരക്ഷിക്കുക',
    createReminders: 'ഓർമ്മപ്പെടുത്തൽ സൃഷ്ടിക്കുക',
    trySample: 'സാമ്പിൾ ഉപയോഗിക്കുക',
  },
  dashboard: {
    morning: 'സുപ്രഭാതം',
    afternoon: 'ശുഭ ഉച്ച',
    evening: 'ശുഭ സന്ധ്യ',
    todaySchedule: 'ഇന്നത്തെ സമയക്രമം',
    nextReminder: 'അടുത്ത മരുന്ന് സമയം',
    scheduledToday: 'ഇന്ന് നിശ്ചയിച്ചത്',
    takenToday: 'കഴിച്ചവ',
    pendingToday: 'ബാക്കിയുള്ളവ',
    weeklyAdherence: '7 ദിവസത്തെ കൃത്യത',
    needsVerification: 'ഓർമ്മപ്പെടുത്തലുകൾക്ക് മുമ്പ് പ്രിസ്ക്രിപ്ഷൻ പരിശോധിക്കണം.',
  },
  medicines: {
    generalUseTitle: 'ഇത് സാധാരണയായി എന്തിനാണ് ഉപയോഗിക്കുന്നത്?',
    simpleTitle: 'ലളിതമായ ഭാഷയിൽ',
    importantTitle: 'പ്രധാന സുരക്ഷാ നിർദ്ദേശങ്ങൾ',
    doctorInstructionsTitle: 'നിങ്ങളുടെ ഡോക്ടറുടെ നിർദ്ദേശങ്ങൾ',
    whyPrescribedTitle: 'ഇത് എനിക്ക് എന്തിനാണ് നൽകിയത്?',
    whyPrescribedBody:
      'മരുന്നിന്റെ പേരിൽ നിന്ന് മാത്രം ഡോക്ടർ ഇത് നിങ്ങൾക്ക് നൽകിയ കൃത്യമായ കാരണം ദവാചെക്കിന് പറയാൻ കഴിയില്ല. ദയവായി ഡോക്ടറോടോ ഫാർമസിസ്റ്റിനോടോ ചോദിക്കുക.',
    safetyDisclaimer:
      'പൊതുവായ മരുന്ന് വിവരങ്ങൾ സാധാരണ ഉപയോഗം മാത്രമാണ് വ്യക്തമാക്കുന്നത്. ഡോക്ടറുടെ നിർദ്ദേശമില്ലാതെ മരുന്ന് മാറ്റുകയോ നിർത്തുകയോ ചെയ്യരുത്.',
  },
  reminders: {
    upcoming: 'വരാനിരിക്കുന്ന ഓർമ്മപ്പെടുത്തലുകൾ',
    completed: 'ഇന്ന് രേഖപ്പെടുത്തിയവ',
    addReminder: 'പരിശോധിച്ച പ്രിസ്ക്രിപ്ഷനിൽ നിന്ന് ചേർക്കുക',
    voiceConfirm: 'സംസാരിച്ച് ഉറപ്പാക്കുക',
  },
  ask: {
    title: 'ദവാചെക്കുമായി സംസാരിക്കൂ',
    subtitle:
      'നിങ്ങളുടെ ഭാഷയിൽ സംസാരിച്ചോ ടൈപ്പ് ചെയ്തോ ഇന്നത്തെ സമയക്രമം നോക്കൂ, മരുന്നുകൾ മനസ്സിലാക്കൂ, ഓർമ്മപ്പെടുത്തൽ ഒരുക്കൂ, അല്ലെങ്കിൽ കുടുംബത്തെ അറിയിക്കൂ — എപ്പോഴും നിങ്ങളുടെ അനുമതിയോടെ.',
    placeholder: 'ചോദിക്കൂ (ഉദാ: 10 മിനിറ്റിനുള്ളിൽ ഓർമ്മപ്പെടുത്തുക)',
    send: 'അയയ്ക്കുക',
    speak: 'സംസാരിക്കാൻ അമർത്തുക',
    stopRecording: 'നിർത്തി അയയ്ക്കുക',
  },
};

const MR: UiStrings = {
  tagline: 'तुमची औषधे समजून घ्या. तुमच्या भाषेत.',
  nav: {
    dashboard: 'आज',
    upload: 'अपलोड',
    verify: 'पडताळणी',
    medicines: 'औषधे',
    ask: 'विचारा',
    reminders: 'स्मरणपत्रे',
    history: 'इतिहास',
    caregivers: 'कुटुंब',
    settings: 'सेटिंग्ज',
  },
  actions: {
    getStarted: 'सुरू करा',
    uploadPrescription: 'प्रिस्क्रिप्शन अपलोड करा',
    askMedicine: 'औषधाबद्दल विचारा',
    listen: 'ऐका',
    stopAudio: 'थांबा',
    taken: 'घेतले',
    notTaken: 'घेतले नाही',
    verifyNow: 'प्रिस्क्रिप्शन पडताळा',
    saveChanges: 'बदल जतन करा',
    createReminders: 'स्मरणपत्रे तयार करा',
    trySample: 'नमुना वापरा',
  },
  dashboard: {
    morning: 'सुप्रभात',
    afternoon: 'नमस्कार',
    evening: 'शुभ संध्याकाळ',
    todaySchedule: 'आजचे वेळापत्रक',
    nextReminder: 'पुढील औषधाची वेळ',
    scheduledToday: 'आज निर्धारित',
    takenToday: 'घेतलेले',
    pendingToday: 'बाकी',
    weeklyAdherence: '7 दिवसांचे पालन',
    needsVerification: 'स्मरणपत्रांपूर्वी प्रिस्क्रिप्शन तपासावे लागेल.',
  },
  medicines: {
    generalUseTitle: 'हे सामान्यतः कशासाठी वापरतात?',
    simpleTitle: 'सोप्या शब्दांत',
    importantTitle: 'महत्वाच्या सुरक्षा सूचना',
    doctorInstructionsTitle: 'तुमच्या डॉक्टरांच्या सूचना',
    whyPrescribedTitle: 'हे मला का दिले आहे?',
    whyPrescribedBody:
      'केवळ औषधाच्या नावावरून डॉक्टरांनी हे तुम्हाला का दिले हे दवाचेक सांगू शकत नाही. कृपया तुमच्या डॉक्टर किंवा फार्मासिस्टना विचारा.',
    safetyDisclaimer:
      'सामान्य माहिती फक्त औषधाचा नेहमीचा वापर सांगते. डॉक्टरांना विचारल्याशिवाय औषध बदलू किंवा बंद करू नका.',
  },
  reminders: {
    upcoming: 'येणारी स्मरणपत्रे',
    completed: 'आज नोंदवलेले',
    addReminder: 'पडताळलेल्या प्रिस्क्रिप्शनमधून स्मरणपत्र जोडा',
    voiceConfirm: 'बोलून पुष्टी करा',
  },
  ask: {
    title: 'दवाचेकशी बोला',
    subtitle:
      'तुमच्या भाषेत बोलून किंवा टाइप करून आजचे वेळापत्रक पहा, औषधे समजून घ्या, स्मरणपत्र तयार करा किंवा कुटुंबाला कळवा — नेहमी तुमच्या संमतीने.',
    placeholder: 'विचारा (उदा: 10 मिनिटांनी स्मरणपत्र सेट करा)',
    send: 'पाठवा',
    speak: 'बोलण्यासाठी दाबा',
    stopRecording: 'थांबून पाठवा',
  },
};

const BN: UiStrings = {
  tagline: 'আপনার ওষুধগুলো বুঝুন। আপনার ভাষায়।',
  nav: {
    dashboard: 'আজ',
    upload: 'আপলোড',
    verify: 'যাচাই',
    medicines: 'ওষুধ',
    ask: 'জিজ্ঞাসা',
    reminders: 'রিমাইন্ডার',
    history: 'ইতিহাস',
    caregivers: 'পরিবার',
    settings: 'সেটিংস',
  },
  actions: {
    getStarted: 'শুরু করুন',
    uploadPrescription: 'প্রেসক্রিপশন আপলোড করুন',
    askMedicine: 'ওষুধ সম্পর্কে জানুন',
    listen: 'শুনুন',
    stopAudio: 'থামান',
    taken: 'খেয়েছি',
    notTaken: 'খাইনি',
    verifyNow: 'প্রেসক্রিপশন যাচাই করুন',
    saveChanges: 'পরিবর্তন সংরক্ষণ করুন',
    createReminders: 'রিমাইন্ডার তৈরি করুন',
    trySample: 'নমুনা দেখুন',
  },
  dashboard: {
    morning: 'সুপ্রভাত',
    afternoon: 'শুভ অপরাহ্ন',
    evening: 'শুভ সন্ধ্যা',
    todaySchedule: 'আজকের সময়সূচি',
    nextReminder: 'পরবর্তী ওষুধের সময়',
    scheduledToday: 'আজ নির্ধারিত',
    takenToday: 'নেওয়া হয়েছে',
    pendingToday: 'বাকি আছে',
    weeklyAdherence: '৭ দিনের নিয়মানুবর্তিতা',
    needsVerification: 'রিমাইন্ডারের আগে প্রেসক্রিপশন যাচাই করা প্রয়োজন।',
  },
  medicines: {
    generalUseTitle: 'এটি সাধারণত কী কাজে ব্যবহৃত হয়?',
    simpleTitle: 'সহজ ভাষায়',
    importantTitle: 'গুরুত্বপূর্ণ সতর্কতা',
    doctorInstructionsTitle: 'আপনার ডাক্তারের নির্দেশনা',
    whyPrescribedTitle: 'এটি আমাকে কেন দেওয়া হয়েছে?',
    whyPrescribedBody:
      'শুধু ওষুধের নাম দেখে আপনার ডাক্তার কেন এটি দিয়েছেন তা দাওয়াচেক বলতে পারে না। অনুগ্রহ করে আপনার ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞাসা করুন।',
    safetyDisclaimer:
      'সাধারণ তথ্য কেবল ওষুধটির প্রচলিত ব্যবহার বোঝায়। ডাক্তারের পরামর্শ ছাড়া কোনো ওষুধ পরিবর্তন বা বন্ধ করবেন না।',
  },
  reminders: {
    upcoming: 'আসন্ন রিমাইন্ডার',
    completed: 'আজ নথিভুক্ত',
    addReminder: 'যাচাইকৃত প্রেসক্রিপশন থেকে রিমাইন্ডার যোগ করুন',
    voiceConfirm: 'বলে নিশ্চিত করুন',
  },
  ask: {
    title: 'দাওয়াচেকের সাথে কথা বলুন',
    subtitle:
      'আপনার ভাষায় কথা বলে বা লিখে আজকের সময়সূচি দেখুন, ওষুধ বুঝুন, রিমাইন্ডার প্রস্তুত করুন বা পরিবারকে জানান — সর্বদা আপনার নিশ্চিতকরণের পর।',
    placeholder: 'জিজ্ঞাসা করুন (যেমন: ১০ মিনিট পর রিমাইন্ডার দাও)',
    send: 'পাঠান',
    speak: 'কথা বলতে ট্যাপ করুন',
    stopRecording: 'থামিয়ে পাঠান',
  },
};

const STRINGS_MAP: Record<SupportedLang, UiStrings> = {
  en: EN,
  hi: HI,
  te: TE,
  ta: TA,
  kn: KN,
  ml: ML,
  mr: MR,
  bn: BN,
};

export const LANGUAGE_NATIVE_LABELS: Record<SupportedLang, string> = {
  en: 'English',
  hi: 'हिन्दी',
  te: 'తెలుగు',
  ta: 'தமிழ்',
  kn: 'ಕನ್ನಡ',
  ml: 'മലയാളം',
  mr: 'मराठी',
  bn: 'বাংলা',
};

export function getStrings(lang: SupportedLang): UiStrings {
  return STRINGS_MAP[lang] ?? EN;
}

export function getSpokenReminderText(
  lang: SupportedLang,
  medicineName: string,
  strength: string,
  dosage: string,
  context: string,
): string {
  const med = `${medicineName} ${strength}`.trim();
  switch (lang) {
    case 'hi':
      return `आपके डॉक्टर के निर्देशानुसार अब ${med} लेने का समय हो गया है। ${dosage}.`;
    case 'te':
      return `మీ వైద్యుడు చెప్పిన విధంగా ఇప్పుడు ${med} తీసుకునే సమయం అయింది. ${dosage}.`;
    case 'ta':
      return `உங்கள் மருத்துவரின் அறிவுறுத்தலின்படி இப்போது ${med} எடுக்கும் நேரம் ஆகிவிட்டது. ${dosage}.`;
    case 'kn':
      return `ನಿಮ್ಮ ವೈದ್ಯರ ಸೂಚನೆಯಂತೆ ಈಗ ${med} ತೆಗೆದುಕೊಳ್ಳುವ ಸಮಯವಾಗಿದೆ. ${dosage}.`;
    case 'ml':
      return `നിങ്ങളുടെ ഡോക്ടറുടെ നിർദ്ദേശപ്രകാരം ഇപ്പോൾ ${med} കഴിക്കേണ്ട സമയമായി. ${dosage}.`;
    case 'mr':
      return `तुमच्या डॉक्टरांच्या सूचनेनुसार आता ${med} घेण्याची वेळ झाली आहे. ${dosage}.`;
    case 'bn':
      return `আপনার ডাক্তারের নির্দেশ অনুযায়ী এখন ${med} নেওয়ার সময় হয়েছে। ${dosage}.`;
    default:
      return `It is time to take your ${med}. ${dosage}${context ? `, ${context}` : ''}.`;
  }
}

export function getVoicePreviewText(lang: SupportedLang): string {
  switch (lang) {
    case 'hi':
      return 'नमस्ते। यह दवाचेक आवाज़ की गति का परीक्षण है।';
    case 'te':
      return 'నమస్కారం. ఇది దవాచెక్ వాయిస్ వేగం పరీక్ష.';
    case 'ta':
      return 'வணக்கம். இது தவாசெக் குரல் வேக சோதனை.';
    case 'kn':
      return 'ನಮಸ್ಕಾರ. ಇದು ದವಾಚೆಕ್ ಧ್ವನಿ ವೇಗ ಪರೀಕ್ಷೆ.';
    case 'ml':
      return 'നമസ്കാരം. ഇത് ദവാചെക്ക് ശബ്ദ വേഗത പരിശോധനയാണ്.';
    case 'mr':
      return 'नमस्कार. ही दवाचेक आवाज वेगाची चाचणी आहे.';
    case 'bn':
      return 'নমস্কার। এটি দাওয়াচেক কণ্ঠস্বরের গতির পরীক্ষা।';
    default:
      return 'Hello. This is a calm DawaCheck voice speed preview.';
  }
}

export function getLandingSampleReminderText(lang: SupportedLang): string {
  switch (lang) {
    case 'hi':
      return 'सुप्रभात। आपके डॉक्टर के निर्देशानुसार अब एक गिलास पानी के साथ आपकी Lisinopril 10 mg गोली लेने का समय हो गया है।';
    case 'te':
      return 'శుభోదయం. మీ వైద్యుడు చెప్పిన విధంగా ఇప్పుడు మీ లిసినోప్రిల్ మాత్రను ఒక గ్లాసు నీటితో వేసుకునే సమయం అయింది.';
    case 'ta':
      return 'காலை வணக்கம். உங்கள் மருத்துவரின் அறிவுறுத்தலின்படி இப்போது ஒரு கிளாஸ் தண்ணீருடன் Lisinopril 10 mg மாத்திரையை எடுக்கும் நேரம்.';
    case 'kn':
      return 'ಶುಭೋದಯ. ನಿಮ್ಮ ವೈದ್ಯರ ಸೂಚನೆಯಂತೆ ಈಗ ಒಂದು ಗ್ಲಾಸ್ ನೀರಿನೊಂದಿಗೆ Lisinopril 10 mg ಮಾತ್ರೆ ತೆಗೆದುಕೊಳ್ಳುವ ಸಮಯ.';
    case 'ml':
      return 'സുപ്രഭാതം. നിങ്ങളുടെ ഡോക്ടറുടെ നിർദ്ദേശപ്രകാരം ഇപ്പോൾ ഒരു ഗ്ലാസ് വെള്ളത്തോടൊപ്പം Lisinopril 10 mg ഗുളിക കഴിക്കേണ്ട സമയമായി.';
    case 'mr':
      return 'सुप्रभात. तुमच्या डॉक्टरांच्या सूचनेनुसार आता एक ग्लास पाण्यासोबत तुमची Lisinopril 10 mg गोळी घेण्याची वेळ झाली आहे.';
    case 'bn':
      return 'সুপ্রভাত। আপনার ডাক্তারের নির্দেশ অনুযায়ী এখন এক গ্লাস জলের সাথে আপনার Lisinopril 10 mg ট্যাবলেট নেওয়ার সময় হয়েছে।';
    default:
      return 'Good morning. It is time to take your Lisinopril 10 milligram tablet with a glass of water, as your doctor instructed.';
  }
}

export function formatTime12Hour(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr || '00'} ${suffix}`;
}

export function formatShortDate(isoDate: string): string {
  const dt = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}
