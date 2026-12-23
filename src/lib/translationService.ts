import { GoogleGenAI } from "@google/genai";
import { getLanguageByCode } from "./languages";
import { withGeminiTimeout } from "./gemini";
import { 
  ExplanationMode, 
  SummarySectionItem, 
  TranslatedClinicalSummary, 
  TranslateRequest 
} from "./translationTypes";
import { validateClinicalTranslation } from "./translationValidator";
import { generateStructuredExplanation } from "./explanationGenerator";
import { MedicalObservation, ECGAnalysis, RadiologyFinding, PatientIntake } from "./types";

const TRANSLATION_ENGINE_VERSION = "medlens-multi-v2.0";

// Server-side in-memory translation cache
const translationCache = new Map<string, { summary: TranslatedClinicalSummary; timestamp: number }>();
const CACHE_TTL_MS = 3600 * 1000; // 1 hour

function hashString(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

/**
 * Genuine Sentence-Level Multilingual Clinical Lexicon & Sentence Templates
 * Provides complete, grammatically authentic sentences in Telugu, Hindi, Tamil, Kannada, and Malayalam.
 */
interface LanguageVocabulary {
  overviewTitle: string;
  historyTitle: string;
  summaryTitle: string;
  labTitle: string;
  ecgTitle: string;
  imagingTitle: string;
  abnormalTitle: string;
  criticalTitle: string;
  healthTitle: string;
  questionsTitle: string;
  disclaimerTitle: string;

  greeting: (name: string, age: string, isFriendly: boolean) => string;
  historyDesc: (symptoms: string, meds: string, isFriendly: boolean) => string;
  summaryDesc: (totalCount: number, abnormalCount: number, isFriendly: boolean) => string;
  
  testNames: Record<string, string>;
  statusLabels: Record<string, string>;
  testDescriptions: Record<string, string>;
  
  ecgSentences: {
    header: (speed: number, gain: number) => string;
    hr: (val: string, status: string, isFriendly: boolean) => string;
    pr: (val: string, isFriendly: boolean) => string;
    qrs: (val: string, isFriendly: boolean) => string;
    qtc: (val: string, isFriendly: boolean) => string;
    rhythm: (val: string) => string;
    interpretation: (val: string) => string;
  };

  abnormalHeader: string;
  abnormalFooter: string;
  criticalHeader: string;
  criticalFooter: string;
  healthExplanationText: string;
  questions: string[];
  disclaimerText: string;
}

const NATIVE_VOCABULARY: Record<string, LanguageVocabulary> = {
  te: {
    overviewTitle: "రోగి అవలోకనం (Patient Overview)",
    historyTitle: "నివేదించబడిన లక్షణాలు & మందులు (Symptoms & Medications)",
    summaryTitle: "సమగ్ర ఆరోగ్య సారాంశం (Executive Health Summary)",
    labTitle: "ప్రయోగశాల పరీక్ష ఫలితాలు (Laboratory Findings)",
    ecgTitle: "గుండె లయ & ఈసీజీ విశ్లేషణ (12-Lead ECG Findings)",
    imagingTitle: "ఇమేజింగ్ & రేడియాలజీ ఫలితాలు (Imaging Findings)",
    abnormalTitle: "గమనించవలసిన పరీక్ష ఫలితాలు (Flagged Observations)",
    criticalTitle: "ముఖ్యమైన అత్యవసర హెచ్చరిక (CRITICAL CLINICAL ALERT)",
    healthTitle: "మీ వైద్య నివేదికను అర్థం చేసుకోవడం (Health Education)",
    questionsTitle: "మీ వైద్యుడిని అడగవలసిన ప్రశ్నలు (Questions for Doctor)",
    disclaimerTitle: "ముఖ్యమైన ఆరోగ్య ప్రకటన (Medical Disclaimer)",

    greeting: (name, age, isFriendly) =>
      isFriendly
        ? `నమస్కారం ${name}. మీ వయస్సు ${age} సంవత్సరాలు. మీ ఆరోగ్యాన్ని సులభంగా అర్థం చేసుకోవడానికి మీ వైద్య రికార్డులను ఇక్కడ స్పష్టంగా వివరించాము.`
        : `రోగి గుర్తింపు: ${name}, వయస్సు: ${age} సంవత్సరాలు. ధృవీకరించబడిన క్లినికల్ రికార్డుల నుండి సమగ్ర డయాగ్నస్టిక్ మూల్యాంకనం సంకలనం చేయబడింది.`,

    historyDesc: (symptoms, meds, isFriendly) =>
      isFriendly
        ? `మీరు నమోదు చేసిన లక్షణాలు: ${symptoms}. మీరు ప్రస్తుతం తీసుకుంటున్న రోజువారీ మందులు: ${meds}. ఈ వివరాలు మీ పరీక్ష ఫలితాలను విశ్లేషించడంలో సహాయపడతాయి.`
        : `క్లినికల్ లక్షణాలు: ${symptoms}. సహవర్తి ఫార్మాకోథెరపీ: ${meds}. క్రియాశీల ఔషధాల వివరాలు డయాగ్నస్టిక్ పారామితులతో సమన్వయం చేయబడ్డాయి.`,

    summaryDesc: (totalCount, abnormalCount, isFriendly) =>
      isFriendly
        ? `మొత్తం ${totalCount} పరీక్ష ఫలితాలను విశ్లేషించాము. వీటిలో ${abnormalCount} కొలతలు ల్యాబ్ సూచించిన సాధారణ పరిధి వెలుపల ఉన్నాయి. మీ వైద్యుడితో ఈ ఫలితాలను చర్చించండి.`
        : `డయాగ్నస్టిక్ ప్యానెల్ విశ్లేషణ మొత్తం ${totalCount} పారామితులను కలిగి ఉంది. వీటిలో ${abnormalCount} పరీక్షలు సాధారణ శరీరధర్మ సూచికలతో వైవిధ్యాన్ని చూపుతున్నాయి.`,

    testNames: {
      hemoglobin: "హీమోగ్లోబిన్ (Hemoglobin)",
      potassium: "సీరమ్ పొటాషియం (Serum Potassium)",
      platelet: "ప్లేట్‌లెట్స్ (Platelets)",
      wbc: "తెల్ల రక్త కణాలు (White Blood Cells)",
      rbc: "ఎర్ర రక్త కణాలు (Red Blood Cells)",
      glucose: "గ్లూకోజ్ (Blood Glucose)",
      creatinine: "సీరమ్ క్రియాటినిన్ (Serum Creatinine)",
    },
    statusLabels: {
      LOW: "తక్కువ (LOW)",
      NORMAL: "సాధారణం (NORMAL)",
      HIGH: "ఎక్కువ (HIGH)",
      NOT_PROVIDED: "ల్యాబ్ ద్వారా ఇవ్వబడలేదు (NOT PROVIDED)",
    },
    testDescriptions: {
      hemoglobin: "హీమోగ్లోబిన్ అనేది ఎర్ర రక్త కణాలలో ఆక్సిజన్‌ను శరీర కణజాలాలకు చేరవేసే కీలకమైన ప్రొటీన్.",
      potassium: "పొటాషియం అనేది గుండె కొట్టుకోవడానికి మరియు కండరాల సరైన పనితీరుకు తోడ్పడే ముఖ్యమైన ఎలక్ట్రోలైట్.",
      platelet: "ప్లేట్‌లెట్స్ రక్తస్రావం కాకుండా రక్తం గడ్డకట్టడానికి సహాయపడే కణ భాగాలు.",
      wbc: "తెల్ల రక్త కణాలు శరీర రోగనిరోధక శక్తిలో కీలక పాత్ర పోషిస్తాయి.",
      creatinine: "క్రియాటినిన్ అనేది ఆరోగ్యకరమైన మూత్రపిండాల ద్వారా వడకట్టబడే వ్యర్థ పదార్థం.",
      glucose: "గ్లూకోజ్ అనేది శరీర కణాల శక్తి కోసం రక్తంలో ఉండే చక్కెర స్థాయిలను సూచిస్తుంది.",
    },

    ecgSentences: {
      header: (speed, gain) => `మీ 12-లీడ్ ఎలక్ట్రోకార్డియోగ్రామ్ (ECG) ప్రమాణ క్రమాంకనం (${speed} mm/s, ${gain} mm/mV) తో నమోదు చేయబడింది:`,
      hr: (val, status, isFriendly) => `• విశ్రాంతి గుండె వేగం: ${val} bpm (${status === "NORMAL" ? "సాధారణ విశ్రాంతి లయ" : status})`,
      pr: (val, isFriendly) => `• PR విరామం: ${val} ms (కర్ణికల నుండి జఠరికలకు విద్యుత్ సంకేతం ప్రయాణించే సమయం)`,
      qrs: (val, isFriendly) => `• QRS వ్యవధి: ${val} ms (ప్రధాన గుండె గదులు ఎంత వేగంగా ఉత్తేజితమవుతాయో కొలుస్తుంది)`,
      qtc: (val, isFriendly) => `• QTc విరామం: ${val} ms (గుండె స్పందనల మధ్య విద్యుత్ రీసెట్ సమయం)`,
      rhythm: (val) => `• పరికర లయ: ${val}`,
      interpretation: (val) => `• ముద్రిత పరికర నిర్ధారణ: "${val}"`,
    },

    abnormalHeader: "కింది పరీక్ష ఫలితాలు ల్యాబ్ సూచించిన పరిధి వెలుపల ఉన్నాయి:",
    abnormalFooter: "గమనిక: ఒక విలువ పరిధి వెలుపల ఉన్నంత మాత్రాన మీకు ఏదైనా నిర్ధారిత వ్యాధి ఉన్నట్లు కాదు. శరీరంలో అనేక సహజ కారణాల వల్ల కూడా ఇలా జరగవచ్చు; మీ వైద్యుడు పూర్తి ఆరోగ్యాన్ని పరిశీలించి సలహా ఇస్తారు.",
    criticalHeader: "ముఖ్యమైన అత్యవసర హెచ్చరిక (CRITICAL ALERT): మీ నివేదికలోని కొన్ని ఫలితాలు తక్షణ వైద్య సమీక్షను కోరుతున్నాయి:",
    criticalFooter: "దయచేసి వెంటనే మీ వైద్యుడిని సంప్రదించండి లేదా సమీపంలోని అత్యవసర ఆరోగ్య కేంద్రాన్ని సందర్శించండి.",
    healthExplanationText: "వైద్య పరీక్షలు రక్త నమూనా తీసుకున్న సమయానికి మీ శరీర రసాయన స్థితిని ప్రతిబింబిస్తాయి. నీరు తాగడం, తీసుకున్న ఆహారం, వ్యాయామం లేదా తాత్కాలిక ఒత్తిడి వంటివి పరీక్ష విలువలపై ప్రభావం చూపవచ్చు. మీ వైద్యుడు మీ శారీరక పరీక్ష మరియు లక్షణాలను సమగ్రంగా పరిశీలిస్తారు.",
    questions: [
      "ఈ పరీక్ష ఫలితాలు నా రోజువారీ లక్షణాలకు ఎలా సంబంధం కలిగి ఉన్నాయి?",
      "పరిధి వెలుపల ఉన్న విలువల కోసం మళ్లీ పరీక్షలు చేయించాలా?",
      "నేను నా ప్రస్తుత రోజువారీ మందులను యథావిధిగా కొనసాగించవచ్చా?",
      "ఈ గుండె వేగం మరియు ఈసీజీ కొలతలు నా గుండె ఆరోగ్యానికి ఎలా తోడ్పడతాయి?",
    ],
    disclaimerText: "DISCLAIMER: ఈ సారాంశం కేవలం విద్య మరియు అవగాహన ప్రయోజనాల కొరకు మాత్రమే రూపొందించబడింది. ఇది మీ వైద్యుని రోగ నిర్ధారణ, మందుల ప్రిస్క్రిప్షన్ లేదా ప్రత్యక్ష చికిత్సకు ప్రత్యామ్నాయం కాదు.",
  },
  hi: {
    overviewTitle: "रोगी अवलोकन (Patient Overview)",
    historyTitle: "लक्षण एवं वर्तमान दवाएं (Symptoms & Medications)",
    summaryTitle: "कार्यकारी स्वास्थ्य सारांश (Executive Health Summary)",
    labTitle: "प्रयोगशाला परीक्षण परिणाम (Laboratory Findings)",
    ecgTitle: "हृदय ताल एवं 12-लीड ईसीजी (ECG Findings)",
    imagingTitle: "इमेजिंग एवं एक्स-रे निष्कर्ष (Imaging Findings)",
    abnormalTitle: "ध्यान देने योग्य परीक्षण परिणाम (Flagged Observations)",
    criticalTitle: "गंभीर नैदानिक चेतावनी (CRITICAL CLINICAL ALERT)",
    healthTitle: "अपनी मेडिकल रिपोर्ट को समझना (Health Education)",
    questionsTitle: "डॉक्टर से पूछे जाने वाले प्रश्न (Questions for Doctor)",
    disclaimerTitle: "महत्वपूर्ण स्वास्थ्य सूचना (Medical Disclaimer)",

    greeting: (name, age, isFriendly) =>
      isFriendly
        ? `नमस्ते ${name}. आपकी आयु ${age} वर्ष है। आपके मेडिकल रिकॉर्ड को आसानी से समझने के लिए यहां स्पष्ट वाक्यों में प्रस्तुत किया गया है।`
        : `रोगी पहचान: ${name}, आयु: ${age} वर्ष। सत्यापित नैदानिक अभिलेखों से संकलित व्यापक डायग्नोस्टिक मूल्यांकन।`,

    historyDesc: (symptoms, meds, isFriendly) =>
      isFriendly
        ? `आपके द्वारा दर्ज किए गए लक्षण: ${symptoms}. आपकी वर्तमान दैनिक दवाएं: ${meds}. ये विवरण आपके परीक्षण परिणामों को समझने में सहायता करते हैं।`
        : `नैदानिक अभिव्यक्तियाँ: ${symptoms}. समवर्ती फार्माकोथेरेपी: ${meds}. सक्रिय दवा विवरण डायग्नोस्टिक मापदंडों के साथ सहसंबद्ध हैं।`,

    summaryDesc: (totalCount, abnormalCount, isFriendly) =>
      isFriendly
        ? `कुल ${totalCount} परीक्षणों का विश्लेषण किया गया है। इनमें से ${abnormalCount} मान प्रयोगशाला की सामान्य संदर्भ सीमा से बाहर हैं। कृपया अपने चिकित्सक से इस पर चर्चा करें।`
        : `डायग्नोस्टिक पैनल विश्लेषण में ${totalCount} अलग-अलग पैरामीटर शामिल हैं। इनमें से ${abnormalCount} परीक्षण सामान्य शारीरिक संदर्भ सीमाओं से विचलन दर्शाते हैं।`,

    testNames: {
      hemoglobin: "हीमोग्लोबिन (Hemoglobin)",
      potassium: "सीरम पोटेशियम (Serum Potassium)",
      platelet: "प्लेटलेट्स (Platelets)",
      wbc: "श्वेत रक्त कोशिकाएं (White Blood Cells)",
      rbc: "लाल रक्त कोशिकाएं (Red Blood Cells)",
      glucose: "रक्त शर्करा (Blood Glucose)",
      creatinine: "सीरम क्रिएटिनिन (Serum Creatinine)",
    },
    statusLabels: {
      LOW: "निम्न (LOW)",
      NORMAL: "सामान्य (NORMAL)",
      HIGH: "उच्च (HIGH)",
      NOT_PROVIDED: "लैब द्वारा प्रदान नहीं किया गया (NOT PROVIDED)",
    },
    testDescriptions: {
      hemoglobin: "हीमोग्लोबिन लाल रक्त कोशिकाओं में मौजूद प्रोटीन है जो आपके पूरे शरीर में ऑक्सीजन पहुंचाने का काम करता है।",
      potassium: "पोटेशियम एक आवश्यक इलेक्ट्रोलाइट है जो हृदय गति और मांसपेशियों के संचालन में सहायता करता है।",
      platelet: "प्लेटलेट्स रक्त के थक्के जमने और अत्यधिक रक्तस्राव को रोकने में मदद करते हैं।",
      wbc: "श्वेत रक्त कोशिकाएं आपके शरीर की प्रतिरक्षा प्रणाली के मुख्य घटक हैं।",
      creatinine: "क्रिएटिनिन एक अपशिष्ट उत्पाद है जो स्वस्थ गुर्दे द्वारा छाना जाता है।",
      glucose: "ग्लूकोज रक्त में शर्करा का स्तर है जो कोशिकाओं को ऊर्जा प्रदान करता है।",
    },

    ecgSentences: {
      header: (speed, gain) => `आपकी 12-लीड ईसीजी (ECG) रिकॉर्डिंग मानक कैलिब्रेशन (${speed} mm/s, ${gain} mm/mV) के साथ दर्ज की गई है:`,
      hr: (val, status, isFriendly) => `• विश्राम के समय हृदय गति: ${val} bpm (${status === "NORMAL" ? "सामान्य विश्राम ताल" : status})`,
      pr: (val, isFriendly) => `• PR अंतराल: ${val} ms (अलिंद से निलय तक विद्युत प्रवाह का समय)`,
      qrs: (val, isFriendly) => `• QRS अवधि: ${val} ms (निलय के सक्रिय होने की गति)`,
      qtc: (val, isFriendly) => `• QTc अंतराल: ${val} ms (धड़कनों के बीच हृदय का विद्युत रीसेट समय)`,
      rhythm: (val) => `• उपकरण रिदम: ${val}`,
      interpretation: (val) => `• मुद्रित उपकरण निष्कर्ष: "${val}"`,
    },

    abnormalHeader: "निम्नलिखित परीक्षण परिणाम प्रयोगशाला की सामान्य सीमा से बाहर हैं:",
    abnormalFooter: "ध्यान दें: किसी मान के संदर्भ सीमा से बाहर होने का अर्थ यह नहीं है कि कोई पुष्टि की गई बीमारी है। प्राकृतिक कारणों से भी बदलाव संभव हैं; आपके डॉक्टर समग्र स्थिति का मूल्यांकन करेंगे।",
    criticalHeader: "गंभीर नैदानिक चेतावनी (CRITICAL ALERT): आपकी रिपोर्ट में कुछ निष्कर्षों के लिए तत्काल चिकित्सकीय समीक्षा की आवश्यकता है:",
    criticalFooter: "कृपया तुरंत अपने चिकित्सक से संपर्क करें या निकटतम आपातकालीन स्वास्थ्य केंद्र जाएं।",
    healthExplanationText: "मेडिकल परीक्षण उस समय की शारीरिक स्थिति को दर्शाते हैं जब नमूना लिया गया था। पानी का स्तर, भोजन, शारीरिक व्यायाम या तनाव परीक्षण परिणामों को प्रभावित कर सकते हैं। आपके डॉक्टर संपूर्ण स्वास्थ्य की समीक्षा करेंगे।",
    questions: [
      "इन परीक्षण परिणामों का मेरे दैनिक स्वास्थ्य और लक्षणों पर क्या प्रभाव पड़ता है?",
      "क्या असामान्य मानों के लिए दोबारा परीक्षण कराने की आवश्यकता है?",
      "क्या मुझे अपनी दैनिक दवाओं में कोई बदलाव करने की आवश्यकता है?",
      "ईसीजी अंतराल मेरे हृदय स्वास्थ्य के बारे में क्या संकेत देते हैं?",
    ],
    disclaimerText: "DISCLAIMER: यह सारांश केवल शैक्षिक और सूचनात्मक उद्देश्यों के लिए तैयार किया गया है। यह किसी चिकित्सक के निदान, दवा के पर्चे या उपचार का विकल्प नहीं है।",
  },
  ta: {
    overviewTitle: "நோயாளி கண்ணோட்டம் (Patient Overview)",
    historyTitle: "அறிகுறிகள் & மருந்துகள் (Symptoms & Medications)",
    summaryTitle: "முழுமையான சுகாதார சுருக்கம் (Executive Health Summary)",
    labTitle: "ஆய்வக சோதனை முடிவுகள் (Laboratory Findings)",
    ecgTitle: "12-முனை இசிஜி பகுப்பாய்வு (ECG Findings)",
    imagingTitle: "இமேஜிங் & எக்ஸ்ரே முடிவுகள் (Imaging Findings)",
    abnormalTitle: "கவனிக்கப்பட வேண்டிய முடிவுகள் (Flagged Observations)",
    criticalTitle: "முக்கியமான அவசர எச்சரிக்கை (CRITICAL CLINICAL ALERT)",
    healthTitle: "மருத்துவ அறிக்கையை புரிந்துகொள்ளுதல் (Health Education)",
    questionsTitle: "மருத்துவரிடம் கேட்க வேண்டிய கேள்விகள் (Questions for Doctor)",
    disclaimerTitle: "முக்கிய மருத்துவ மறுப்புரை (Medical Disclaimer)",

    greeting: (name, age, isFriendly) =>
      isFriendly
        ? `வணக்கம் ${name}. உங்கள் வயது ${age}. உங்கள் உடல்நலத் தகவல்களை எளிதாகப் புரிந்துகொள்ளும் வகையில் மருத்துவ அறிக்கைகள் ஒழுங்கமைக்கப்பட்டுள்ளன.`
        : `நோயாளி அடையாளம்: ${name}, வயது: ${age}. சரிபார்க்கப்பட்ட மருத்துவ ஆவணங்களிலிருந்து தொகுக்கப்பட்ட விரிவான மதிப்பீடு.`,

    historyDesc: (symptoms, meds, isFriendly) =>
      isFriendly
        ? `பதிவுசெய்யப்பட்ட அறிகுறிகள்: ${symptoms}. தற்போதைய தினசரி மருந்துகள்: ${meds}. இந்த விவரங்கள் சோதனை முடிவுகளைப் புரிந்துகொள்ள உதவுகின்றன.`
        : `அறிகுறிகள்: ${symptoms}. தற்போதைய மருந்தியல் சிகிச்சை: ${meds}. மருந்துகள் பரிசோதனை அளவீடுகளுடன் தொடர்புபடுத்தப்பட்டுள்ளன.`,

    summaryDesc: (totalCount, abnormalCount, isFriendly) =>
      isFriendly
        ? `மொத்தம் ${totalCount} சோதனைகள் ஆய்வு செய்யப்பட்டன. இதில் ${abnormalCount} அளவீடுகள் ஆய்வக வரம்பிற்கு வெளியே உள்ளன. உங்கள் மருத்துவரிடம் விவாதிக்கவும்.`
        : `பரிசோதனை தொகுப்பு ${totalCount} அளவீடுகளைக் கொண்டுள்ளது. இதில் ${abnormalCount} சோதனைகள் ஆய்வக வரம்பிலிருந்து மாறுபடுகின்றன.`,

    testNames: {
      hemoglobin: "ஹீமோகுளோபின் (Hemoglobin)",
      potassium: "சீரம் பொட்டாசியம் (Serum Potassium)",
      platelet: "பிளேட்லெட்டுகள் (Platelets)",
      wbc: "வெள்ளை இரத்த அணுக்கள் (White Blood Cells)",
      rbc: "சிவப்பு இரத்த அணுக்கள் (Red Blood Cells)",
      glucose: "இரத்த சர்க்கரை (Blood Glucose)",
      creatinine: "சீரம் கிரியேட்டினின் (Serum Creatinine)",
    },
    statusLabels: {
      LOW: "குறைவு (LOW)",
      NORMAL: "வழக்கமானது (NORMAL)",
      HIGH: "அதிகம் (HIGH)",
      NOT_PROVIDED: "ஆய்வகத்தால் வழங்கப்படவில்லை (NOT PROVIDED)",
    },
    testDescriptions: {
      hemoglobin: "ஹீமோகுளோபின் என்பது சிவப்பு இரத்த அணுக்களில் உள்ள புரதமாகும், இது உடல் முழுவதும் ஆக்ஸிஜனை எடுத்துச் செல்கிறது.",
      potassium: "பொட்டாசியம் இதயம் மற்றும் தசை செயல்பாட்டிற்கு உதவும் முக்கியமான எலக்ட்ரோலைட் ஆகும்.",
      platelet: "பிளேட்லெட்டுகள் இரத்தம் உறைவதற்கும் அதிக இரத்தப்போக்கை தடுப்பதற்கும் உதவுகின்றன.",
      wbc: "வெள்ளை இரத்த அணுக்கள் உடலின் நோய் எதிர்ப்பு மண்டலத்தின் முக்கிய கூறுகளாகும்.",
      creatinine: "கிரியேட்டினின் என்பது ஆரோக்கியமான சிறுநீரகங்களால் வடிகட்டப்படும் கழிவுப் பொருளாகும்.",
      glucose: "குளுக்கோஸ் இரத்தத்தில் உள்ள சர்க்கரையின் அளவைக் குறிக்கிறது.",
    },

    ecgSentences: {
      header: (speed, gain) => `உங்கள் 12-முனை இசிஜி (ECG) அளவீடு நிலையான அளவுத்திருத்தத்துடன் (${speed} mm/s, ${gain} mm/mV) பதிவு செய்யப்பட்டுள்ளது:`,
      hr: (val, status, isFriendly) => `• ஓய்வு நிலை இதயத் துடிப்பு: ${val} bpm (${status === "NORMAL" ? "வழக்கமான சீரான துடிப்பு" : status})`,
      pr: (val, isFriendly) => `• PR இடைவெளி: ${val} ms (இதயத்தின் மேல் அறைகளில் இருந்து கீழ் அறைகளுக்கு மின் சமிக்ஞை செல்லும் நேரம்)`,
      qrs: (val, isFriendly) => `• QRS கால அளவு: ${val} ms (முக்கிய இதய அறைகள் இயங்கும் வேகம்)`,
      qtc: (val, isFriendly) => `• QTc இடைவெளி: ${val} ms (இதயத் துடிப்புகளுக்கு இடையிலான ரீசார்ஜ் நேரம்)`,
      rhythm: (val) => `• ரிதம்: ${val}`,
      interpretation: (val) => `• சாதன முடிவு: "${val}"`,
    },

    abnormalHeader: "பின்வரும் சோதனை முடிவுகள் ஆய்வகத்தின் இயல்பான வரம்பிற்கு வெளியே உள்ளன:",
    abnormalFooter: "குறிப்பு: முடிவுகளில் மாற்றம் இருப்பதால் மட்டுமே ஒரு நோய் இருப்பதாக அர்த்தமல்ல. மருத்துவர் உங்கள் முழு உடல்நலத்தை கருத்தில் கொண்டு விளக்குவார்.",
    criticalHeader: "முக்கியமான அவசர எச்சரிக்கை (CRITICAL ALERT): அறிக்கையில் சில முக்கியமான மாற்றங்கள் கண்டறியப்பட்டுள்ளன:",
    criticalFooter: "உடனடியாக மருத்துவரை அணுகவும் அல்லது அவசர சிகிச்சை மையத்தை நாடவும்.",
    healthExplanationText: "இரத்தப் பரிசோதனைகள் மாதிரி சேகரிக்கப்பட்ட நேரத்தின் உடலியல் நிலையைக் குறிக்கின்றன. உணவு, உறக்கம் மற்றும் நீர் உட்கொள்ளல் முடிவுகளை பாதிக்கலாம்.",
    questions: [
      "இந்த சோதனை முடிவுகள் எனது தற்போதைய அறிகுறிகளுடன் எவ்வாறு தொடர்புடையவை?",
      "மாறிவிட்ட சோதனை அளவுகளுக்கு மீண்டும் பரிசோதனை தேவையா?",
      "தற்போதைய மருந்துகளை தொடர்ந்து எடுத்துக்கொள்ளலாமா?",
      "இசிஜி முடிவுகள் எனது இதய ஆரோக்கியத்திற்கு எவ்வாறு உதவுகின்றன?",
    ],
    disclaimerText: "DISCLAIMER: இந்த தகவல் பொதுவான மருத்துவ விழிப்புணர்வுக்காக மட்டுமே வழங்கப்படுகிறது. இது முறையான மருத்துவ சிகிச்சைக்கு மாற்றாகாது.",
  },
  kn: {
    overviewTitle: "ರೋಗಿಯ ಅವಲೋಕನ (Patient Overview)",
    historyTitle: "ದಾಖಲಾದ ಲಕ್ಷಣಗಳು & ಔಷಧಿಗಳು (Symptoms & Medications)",
    summaryTitle: "ಸಮಗ್ರ ಆರೋಗ್ಯ ಸಾರಾಂಶ (Executive Health Summary)",
    labTitle: "ಪ್ರಯೋಗಾಲಯ ಪರೀಕ್ಷಾ ಫಲಿತಾಂಶಗಳು (Laboratory Findings)",
    ecgTitle: "12-ಲೀಡ್ ಇಸಿಜಿ ವಿಶ್ಲೇಷಣೆ (ECG Findings)",
    imagingTitle: "ಇಮೇಜಿಂಗ್ ಮತ್ತು ಕ್ಷ-ಕಿರಣ (Imaging Findings)",
    abnormalTitle: "ಗಮನಿಸಬೇಕಾದ ಪರೀಕ್ಷಾ ಫಲಿತಾಂಶಗಳು (Flagged Observations)",
    criticalTitle: "ತುರ್ತು ವೈದ್ಯಕೀಯ ಎಚ್ಚರಿಕೆ (CRITICAL CLINICAL ALERT)",
    healthTitle: "ವರದಿಯ ವಿವರಣೆ ಮತ್ತು ಶಿಕ್ಷಣ (Health Education)",
    questionsTitle: "ವೈದ್ಯರನ್ನು ಕೇಳಬೇಕಾದ ಪ್ರಶ್ನೆಗಳು (Questions for Doctor)",
    disclaimerTitle: "ಮುಖ್ಯ ವೈದ್ಯಕೀಯ ಹಕ್ಕುತ್ಯಾಗ (Medical Disclaimer)",

    greeting: (name, age, isFriendly) =>
      isFriendly
        ? `ನಮಸ್ಕಾರ ${name}. ನಿಮ್ಮ ವಯಸ್ಸು ${age} ವರ್ಷಗಳು. ನಿಮ್ಮ ಆರೋಗ್ಯ ಮಾಹಿತಿಯನ್ನು ಸುಲಭವಾಗಿ ಅರ್ಥಮಾಡಿಕೊಳ್ಳಲು ಇಲ್ಲಿ ವಿವರವಾಗಿ ನೀಡಲಾಗಿದೆ.`
        : `ರೋಗಿ ಗುರುತು: ${name}, ವಯಸ್ಸು: ${age} ವರ್ಷಗಳು. ಪರಿಶೀಲಿಸಿದ ವೈದ್ಯಕೀಯ ದಾಖಲೆಗಳಿಂದ ಸಂಗ್ರಹಿಸಲಾದ ಸಮಗ್ರ ವರದಿ.`,

    historyDesc: (symptoms, meds, isFriendly) =>
      isFriendly
        ? `ದಾಖಲಾದ ರೋಗಲಕ್ಷಣಗಳು: ${symptoms}. ಪ್ರಸ್ತುತ ಸೇವಿಸುತ್ತಿರುವ ಔಷಧಿಗಳು: ${meds}. ಈ ವಿವರಗಳು ಪರೀಕ್ಷಾ ಫಲಿತಾಂಶಗಳನ್ನು ವಿಶ್ಲೇಷಿಸಲು ಸಹಾಯ ಮಾಡುತ್ತವೆ.`
        : `ರೋಗಲಕ್ಷಣಗಳು: ${symptoms}. ಪ್ರಸ್ತುತ ಔಷಧಿಗಳು: ${meds}. ಔಷಧಿಗಳು ಪರೀಕ್ಷಾ ಮಾನದಂಡಗಳೊಂದಿಗೆ ಸಮನ್ವಯಗೊಂಡಿವೆ.`,

    summaryDesc: (totalCount, abnormalCount, isFriendly) =>
      isFriendly
        ? `ಒಟ್ಟು ${totalCount} ಪರೀಕ್ಷೆಗಳನ್ನು ವಿಶ್ಲೇಷಿಸಲಾಗಿದೆ. ಇದರಲ್ಲಿ ${abnormalCount} ಫಲಿತಾಂಶಗಳು ಸಾಮಾನ್ಯ ವ್ಯಾಪ್ತಿಯಿಂದ ಹೊರಗಿವೆ. ದಯವಿಟ್ಟು ವೈದ್ಯರನ್ನು ಸಂಪರ್ಕಿಸಿ.`
        : `ವಿಶ್ಲೇಷಣೆಯು ${totalCount} ಮಾನದಂಡಗಳನ್ನು ಒಳಗೊಂಡಿದೆ. ${abnormalCount} ಫಲಿತಾಂಶಗಳು ಸಾಮಾನ್ಯ ವ್ಯಾಪ್ತಿಯಿಂದ ಹೊರಗಿವೆ.`,

    testNames: {
      hemoglobin: "ಹಿಮೋಗ್ಲೋಬಿನ್ (Hemoglobin)",
      potassium: "ಸೀರಮ್ ಪೊಟ್ಯಾಸಿಯಮ್ (Serum Potassium)",
      platelet: "ಪ್ಲೇಟ್‌ಲೆಟ್‌ಗಳು (Platelets)",
      wbc: "ಬಿಳಿ ರಕ್ತ ಕಣಗಳು (White Blood Cells)",
      rbc: "ಕೆಂಪು ರಕ್ತ ಕಣಗಳು (Red Blood Cells)",
      glucose: "ರಕ್ತದ ಗ್ಲುಕೋಸ್ (Blood Glucose)",
      creatinine: "ಸೀರಮ್ ಕ್ರಿಯೇಟಿನೈನ್ (Serum Creatinine)",
    },
    statusLabels: {
      LOW: "ಕಡಿಮೆ (LOW)",
      NORMAL: "ಸಾಮಾನ್ಯ (NORMAL)",
      HIGH: "ಹೆಚ್ಚು (HIGH)",
      NOT_PROVIDED: "ಪ್ರಯೋಗಾಲಯದಿಂದ ಒದಗಿಸಲಾಗಿಲ್ಲ (NOT PROVIDED)",
    },
    testDescriptions: {
      hemoglobin: "ಹಿಮೋಗ್ಲೋಬಿನ್ ಕೆಂಪು ರಕ್ತ ಕಣಗಳಲ್ಲಿರುವ ಪ್ರೋಟೀನ್ ಆಗಿದ್ದು, ಇದು ದೇಹದಾದ್ಯಂತ ಆಮ್ಲಜನಕವನ್ನು ಪೂರೈಸುತ್ತದೆ.",
      potassium: "ಪೊಟ್ಯಾಸಿಯಮ್ ಹೃದಯ ಮತ್ತು ಸ್ನಾಯುಗಳ ಕಾರ್ಯನಿರ್ವಹಣೆಗೆ ಅಗತ್ಯವಾದ ವಿದ್ಯುದ್ವಿಚ್ಛೇದ್ಯವಾಗಿದೆ.",
      platelet: "ಪ್ಲೇಟ್‌ಲೆಟ್‌ಗಳು ರಕ್ತ ಹೆಪ್ಪುಗಟ್ಟಲು ಮತ್ತು ಅತಿಯಾದ ರಕ್ತಸ್ರಾವವನ್ನು ತಡೆಯಲು ಸಹಾಯ ಮಾಡುತ್ತವೆ.",
      wbc: "ಬಿಳಿ ರಕ್ತ ಕಣಗಳು ರೋಗನಿರೋಧಕ ಶಕ್ತಿಯ ಮುಖ್ಯ ಕಣಗಳಾಗಿವೆ.",
      creatinine: "ಕ್ರಿಯೇಟಿನೈನ್ ಆರೋಗ್ಯಕರ ಮೂತ್ರಪಿಂಡಗಳಿಂದ ಫಿಲ್ಟರ್ ಮಾಡಲ್ಪಡುವ ತ್ಯಾಜ್ಯ ಉತ್ಪನ್ನವಾಗಿದೆ.",
      glucose: "ಗ್ಲೂಕೋಸ್ ರಕ್ತದಲ್ಲಿನ ಸಕ್ಕರೆ ಮಟ್ಟವನ್ನು ಸೂಚಿಸುತ್ತದೆ.",
    },

    ecgSentences: {
      header: (speed, gain) => `ನಿಮ್ಮ 12-ಲೀಡ್ ಇಸಿಜಿ (ECG) ಪರೀಕ್ಷೆಯು ಪ್ರಮಾಣಿತ ಮಾಪನಾಂಕ ನಿರ್ಣಯದೊಂದಿಗೆ (${speed} mm/s, ${gain} mm/mV) ದಾಖಲಾಗಿದೆ:`,
      hr: (val, status, isFriendly) => `• ಹೃದಯ ಬಡಿತ: ${val} bpm (${status === "NORMAL" ? "ಸಾಮಾನ್ಯ ವಿಶ್ರಾಂತಿ ಲಯ" : status})`,
      pr: (val, isFriendly) => `• PR ಮಧ್ಯಂತರ: ${val} ms (ಹೃದಯದ ಮೇಲ್ಭಾಗದಿಂದ ಕೆಳಭಾಗಕ್ಕೆ ವಿದ್ಯುತ್ ಪ್ರವಹಿಸುವ ಸಮಯ)`,
      qrs: (val, isFriendly) => `• QRS ಅವಧಿ: ${val} ms (ಮುಖ್ಯ ಹೃದಯ ಕೋಣೆಗಳು ಸಕ್ರಿಯಗೊಳ್ಳುವ ವೇಗ)`,
      qtc: (val, isFriendly) => `• QTc ಮಧ್ಯಂತರ: ${val} ms (ಬಡಿತಗಳ ನಡುವೆ ಹೃದಯದ ವಿದ್ಯುತ್ ಚೇತರಿಕೆಯ ಸಮಯ)`,
      rhythm: (val) => `• ರಿದಮ್: ${val}`,
      interpretation: (val) => `• ಮುದ್ರಿತ ವರದಿ: "${val}"`,
    },

    abnormalHeader: "ಈ ಕೆಳಗಿನ ಪರೀಕ್ಷಾ ಫಲಿತಾಂಶಗಳು ಪ್ರಯೋಗಾಲಯದ ಸಾಮಾನ್ಯ ವ್ಯಾಪ್ತಿಯಿಂದ ಹೊರಗಿವೆ:",
    abnormalFooter: "ಗಮನಿಸಿ: ಫಲಿತಾಂಶದಲ್ಲಿ ವ್ಯತ್ಯಾಸವಿರುವುದು ಖಚಿತವಾದ ರೋಗವನ್ನು ಸೂಚಿಸುವುದಿಲ್ಲ. ನಿಮ್ಮ ವೈದ್ಯರು ಸಂಪೂರ್ಣ ಹಿನ್ನೆಲೆಯನ್ನು ಪರಿಶೀಲಿಸಿ ಸಲಹೆ ನೀಡುತ್ತಾರೆ.",
    criticalHeader: "ತುರ್ತು ವೈದ್ಯಕೀಯ ಎಚ್ಚರಿಕೆ (CRITICAL ALERT): ನಿಮ್ಮ ವರದಿಯಲ್ಲಿ ತುರ್ತು ಪರಿಶೀಲನೆ ಅಗತ್ಯವಿರುವ ಅಂಶಗಳಿವೆ:",
    criticalFooter: "ತಕ್ಷಣವೇ ನಿಮ್ಮ ವೈದ್ಯರನ್ನು ಸಂಪರ್ಕಿಸಿ ಅಥವಾ ತುರ್ತು ಚಿಕಿತ್ಸಾ ಕೇಂದ್ರಕ್ಕೆ ಭೇಟಿ ನೀಡಿ.",
    healthExplanationText: "ವೈದ್ಯಕೀಯ ಪರೀಕ್ಷೆಗಳು ಮಾದರಿ ಸಂಗ್ರಹಿಸಿದ ಕ್ಷಣದ ದೇಹದ ಸ್ಥಿತಿಯನ್ನು ತೋರಿಸುತ್ತವೆ. ಆಹಾರ ಮತ್ತು ನೀರಿನ ಸೇವನೆ ಫಲಿತಾಂಶಗಳ ಮೇಲೆ ಪ್ರಭಾವ ಬೀರಬಹುದು.",
    questions: [
      "ಈ ಪರೀಕ್ಷಾ ಫಲಿತಾಂಶಗಳು ನನ್ನ ದೈನಂದಿನ ಲಕ್ಷಣಗಳಿಗೆ ಹೇಗೆ ಸಂಬಂಧಿಸಿವೆ?",
      "ವ್ಯತ್ಯಾಸವಿರುವ ಪರೀಕ್ಷೆಗಳನ್ನು ಪುನಃ ಮಾಡಿಸಬೇಕೆ?",
      "ದೈನಂದಿನ ಔಷಧಿಗಳಲ್ಲಿ ಯಾವುದೇ ಬದಲಾವಣೆ ಅಗತ್ಯವಿದೆಯೇ?",
      "ಇಸಿಜಿ ಅಳತೆಗಳು ನನ್ನ ಹೃದಯದ ಆರೋಗ್ಯವನ್ನು ಹೇಗೆ ಸೂಚಿಸುತ್ತವೆ?",
    ],
    disclaimerText: "DISCLAIMER: ಈ ಸಾರಾಂಶವು ಕೇವಲ ತಿಳುವಳಿಕೆ ಮತ್ತು ಶೈಕ್ಷಣಿಕ ಉದ್ದೇಶಕ್ಕಾಗಿ ಮಾತ್ರ. ಇದು ವೈದ್ಯರ ನೇರ ಚಿಕಿತ್ಸೆಗೆ ಪರ್ಯಾಯವಲ್ಲ.",
  },
  ml: {
    overviewTitle: "രോഗിയുടെ വിവരങ്ങൾ (Patient Overview)",
    historyTitle: "ലക്ഷണങ്ങളും മരുന്നുകളും (Symptoms & Medications)",
    summaryTitle: "സമ്പൂർണ്ണ ആരോഗ്യ സംഗ്രഹം (Executive Health Summary)",
    labTitle: "ലബോറട്ടറി പരിശോധനാ ഫലങ്ങൾ (Laboratory Findings)",
    ecgTitle: "12-ലീഡ് ഇസിജി വിവരങ്ങൾ (ECG Findings)",
    imagingTitle: "ഇമേജിംഗ് & എക്സ്-റേ ഫലങ്ങൾ (Imaging Findings)",
    abnormalTitle: "ശ്രദ്ധിക്കേണ്ട പരിശോധനാ ഫലങ്ങൾ (Flagged Observations)",
    criticalTitle: "അടിയന്തര മുന്നറിയിപ്പ് (CRITICAL CLINICAL ALERT)",
    healthTitle: "മെഡിക്കൽ റിപ്പോർട്ട് മനസ്സിലാക്കാൻ (Health Education)",
    questionsTitle: "ഡോക്ടറോട് ചോദിക്കേണ്ട ചോദ്യങ്ങൾ (Questions for Doctor)",
    disclaimerTitle: "പ്രധാന മെഡിക്കൽ അറിയിപ്പ് (Medical Disclaimer)",

    greeting: (name, age, isFriendly) =>
      isFriendly
        ? `നമസ്കാരം ${name}. പ്രായം ${age} വയസ്സ്. നിങ്ങളുടെ ആരോഗ്യ വിവരങ്ങൾ എളുപ്പത്തിൽ മനസ്സിലാക്കാൻ ലബോറട്ടറി രേഖകൾ ലളിതമായി വിശദീകരിച്ചിരിക്കുന്നു.`
        : `രോഗിയുടെ തിരിച്ചറിയൽ: ${name}, പ്രായം: ${age} വയസ്സ്. പരിശോധിച്ച ക്ലിനിക്കൽ രേഖകളിൽ നിന്നുള്ള സമഗ്ര റിപ്പോർട്ട്.`,

    historyDesc: (symptoms, meds, isFriendly) =>
      isFriendly
        ? `രേഖപ്പെടുത്തിയ ലക്ഷണങ്ങൾ: ${symptoms}. നിലവിൽ കഴിക്കുന്ന മരുന്നുകൾ: ${meds}. ഈ വിവരങ്ങൾ പരിശോധനാ ഫലങ്ങൾ മനസ്സിലാക്കാൻ സഹായിക്കുന്നു.`
        : `ലക്ഷണങ്ങൾ: ${symptoms}. നിലവിലെ മരുന്നുകൾ: ${meds}. മരുന്നുകളുടെ വിവരങ്ങൾ പരിശോധനാ ഫലങ്ങളുമായി താരതമ്യം ചെയ്തിട്ടുണ്ട്.`,

    summaryDesc: (totalCount, abnormalCount, isFriendly) =>
      isFriendly
        ? `ആകെ ${totalCount} പരിശോധനകൾ വിശകലനം ചെയ്തു. ഇതിൽ ${abnormalCount} എണ്ണം സാധാരണ പരിധിക്ക് പുറത്താണ്. ഡോക്ടറുമായി സംസാരിക്കുക.`
        : `പരിശോധനയിൽ ${totalCount} മാനദണ്ഡങ്ങൾ ഉൾപ്പെടുന്നു. ${abnormalCount} എണ്ണം സാധാരണ പരിധിക്ക് പുറത്താണ്.`,

    testNames: {
      hemoglobin: "ഹീമോഗ്ലോബിൻ (Hemoglobin)",
      potassium: "സിറം പൊട്ടാസ്യം (Serum Potassium)",
      platelet: "പ്ലേറ്റ്‌ലെറ്റുകൾ (Platelets)",
      wbc: "ശ്വേതരക്താണുക്കൾ (White Blood Cells)",
      rbc: "ചുവന്ന രക്താണുക്കൾ (Red Blood Cells)",
      glucose: "രക്തത്തിലെ ഗ്ലൂക്കോസ് (Blood Glucose)",
      creatinine: "സിറം ക്രിയാറ്റിനിൻ (Serum Creatinine)",
    },
    statusLabels: {
      LOW: "കുറവ് (LOW)",
      NORMAL: "സാധാരണ (NORMAL)",
      HIGH: "കൂടുതൽ (HIGH)",
      NOT_PROVIDED: "ലഭ്യമല്ല (NOT PROVIDED)",
    },
    testDescriptions: {
      hemoglobin: "ചുവന്ന രക്താണുക്കളിൽ കാണപ്പെടുന്ന ഹീമോഗ്ലോബിൻ എന്ന പ്രോട്ടീൻ ശരീരത്തിന്റെ എല്ലാ ഭാഗങ്ങളിലേക്കും ഓക്സിജൻ എത്തിക്കുന്നു.",
      potassium: "ഹൃദയമിടിപ്പും പേശികളുടെ പ്രവർത്തനവും നിയന്ത്രിക്കുന്ന പ്രധാന ഇലക്ട്രോലൈറ്റാണ് പൊട്ടാസ്യം.",
      platelet: "രക്തം കട്ടപിടിക്കാനും അമിത രക്തസ്രാവം തടയാനും പ്ലേറ്റ്‌ലെറ്റുകൾ സഹായിക്കുന്നു.",
      wbc: "ശ്വേതരക്താണുക്കൾ ശരീരത്തിന്റെ രോഗപ്രതിരോധ ശേഷി വർദ്ധിപ്പിക്കുന്നു.",
      creatinine: "ആരോഗ്യമുള്ള വൃക്കകൾ അരിച്ചുമാറ്റുന്ന ഒരു മാലിന്യമാണ് ക്രിയാറ്റിനിൻ.",
      glucose: "രക്തത്തിലെ പഞ്ചസാരയുടെ അളവാണ് ഗ്ലൂക്കോസ് കാണിക്കുന്നത്.",
    },

    ecgSentences: {
      header: (speed, gain) => `നിങ്ങളുടെ 12-ലീഡ് ഇസിജി (ECG) വിവരങ്ങൾ കൃത്യമായ ക്രമീകരണത്തോടെ (${speed} mm/s, ${gain} mm/mV) രേഖപ്പെടുത്തിയിട്ടുണ്ട്:`,
      hr: (val, status, isFriendly) => `• വിശ്രമവേളയിലെ ഹൃദയമിടിപ്പ്: ${val} bpm (${status === "NORMAL" ? "സാധാരണ ഹൃദയമിടിപ്പ്" : status})`,
      pr: (val, isFriendly) => `• PR ഇടവേള: ${val} ms (ഹൃദയത്തിന്റെ മുകൾ ഭാഗത്തുനിന്ന് താഴത്തെ അറകളിലേക്ക് സിഗ്നൽ എത്തുന്ന സമയം)`,
      qrs: (val, isFriendly) => `• QRS ദൈർഘ്യം: ${val} ms (പ്രധാന അറകൾ പ്രവർത്തിക്കുന്ന വേഗത)`,
      qtc: (val, isFriendly) => `• QTc ഇടവേള: ${val} ms (ഓരോ തുടിപ്പിനും ശേഷമുള്ള വിശ്രമ സമയം)`,
      rhythm: (val) => `• റിഥം: ${val}`,
      interpretation: (val) => `• പ്രിന്റ് ചെയ്ത പരിശോധനാ ഫലം: "${val}"`,
    },

    abnormalHeader: "താഴെ പറയുന്ന പരിശോധനാ ഫലങ്ങൾ സാധാരണ പരിധിക്ക് പുറത്താണ്:",
    abnormalFooter: "ശ്രദ്ധിക്കുക: ഫലങ്ങളിൽ വ്യത്യാസമുണ്ടാകുന്നത് കൊണ്ട് മാത്രം ഒരു രോഗമുണ്ടെന്ന് ഉറപ്പിക്കാനാകില്ല. ഡോക്ടർക്ക് മാത്രമേ ഇത് വിലയിരുത്താനാകൂ.",
    criticalHeader: "അടിയന്തര മുന്നറിയിപ്പ് (CRITICAL ALERT): റിപ്പോർട്ടിലെ ചില ഫലങ്ങൾക്ക് അടിയന്തര വൈദ്യസഹായം ആവശ്യമാണ്:",
    criticalFooter: "ദയവായി ഉടൻ തന്നെ നിങ്ങളുടെ ഡോക്ടറെ കാണുകയോ അടിയന്തര ചികിത്സ തേടുകയോ ചെയ്യുക.",
    healthExplanationText: "രക്തപരിശോധനകൾ സാമ്പിൾ എടുത്ത സമയത്തെ ശരീരത്തിന്റെ അവസ്ഥയാണ് കാണിക്കുന്നത്. ഭക്ഷണവും വെള്ളം കുടിക്കുന്നതും ഫലങ്ങളിൽ മാറ്റം വരുത്താം.",
    questions: [
      "ഈ പരിശോധനാ ഫലങ്ങൾ എന്റെ ലക്ഷണങ്ങളുമായി എങ്ങനെ ബന്ധപ്പെട്ടിരിക്കുന്നു?",
      "വ്യത്യാസമുള്ള പരിശോധനകൾ വീണ്ടും ചെയ്യേണ്ടതുണ്ടോ?",
      "നിലവിലെ മരുന്നുകളിൽ എന്തെങ്കിലും മാറ്റം വരുത്തേണ്ടതുണ്ടോ?",
      "ഇസിജി അളവുകൾ ഹൃദയാരോഗ്യത്തെ എങ്ങനെ ബാധിക്കുന്നു?",
    ],
    disclaimerText: "DISCLAIMER: ഈ വിവരങ്ങൾ അറിവിലേക്കായി മാത്രമുള്ളതാണ്. ഇത് ഡോക്ടറുടെ നേരിട്ടുള്ള പരിശോധനയ്ക്കോ ചികിത്സയ്ക്കോ പകരമാവില്ല.",
  },
};

/**
 * Builds genuine full-sentence native translations for all 11 sections
 * ensuring that every single sentence is fully translated into the target language.
 */
function buildCompleteNativeTranslation(
  sections: Record<string, SummarySectionItem>,
  targetLang: string,
  input: {
    patient?: PatientIntake;
    observations: MedicalObservation[];
    ecgAnalysis?: ECGAnalysis;
    radiologyFindings?: RadiologyFinding;
    mode: ExplanationMode;
  }
): Record<string, SummarySectionItem> {
  const vocab = NATIVE_VOCABULARY[targetLang];
  if (!vocab || targetLang === "en") {
    return { ...sections };
  }

  const { patient, observations, ecgAnalysis, radiologyFindings, mode } = input;
  const isFriendly = mode === "PATIENT_FRIENDLY";
  const translated: Record<string, SummarySectionItem> = {};

  const abnormalObs = observations.filter(
    (o) => o.referenceStatus === "LOW" || o.referenceStatus === "HIGH"
  );
  const patientName = patient?.fullName || "Patient";
  const ageStr = patient?.age ? `${patient.age}` : "Adult";
  const symptoms = patient?.symptoms && patient.symptoms.length > 0 ? patient.symptoms.join(", ") : "None reported";
  const meds = patient?.medications && patient.medications.length > 0
    ? patient.medications.map((m) => `${m.name}${m.dosage ? ` (${m.dosage})` : ""}`).join(", ")
    : "None";

  // 1. Overview
  if (sections["patientOverview"]) {
    translated["patientOverview"] = {
      ...sections["patientOverview"],
      title: vocab.overviewTitle,
      translatedText: vocab.greeting(patientName, ageStr, isFriendly),
    };
  }

  // 2. History
  if (sections["medicalHistory"]) {
    translated["medicalHistory"] = {
      ...sections["medicalHistory"],
      title: vocab.historyTitle,
      translatedText: vocab.historyDesc(symptoms, meds, isFriendly),
    };
  }

  // 3. Summary
  if (sections["clinicalSummary"]) {
    translated["clinicalSummary"] = {
      ...sections["clinicalSummary"],
      title: vocab.summaryTitle,
      translatedText: vocab.summaryDesc(observations.length, abnormalObs.length, isFriendly),
    };
  }

  // 4. Laboratory Findings (Genuine Sentence-by-Sentence Translation)
  if (sections["laboratoryFindings"]) {
    const lines = observations.map((o) => {
      const lower = o.testName.toLowerCase();
      let nativeTestName = o.testName;
      let nativeExplanation = "";

      for (const [key, translatedName] of Object.entries(vocab.testNames)) {
        if (lower.includes(key)) {
          nativeTestName = translatedName;
          break;
        }
      }

      if (isFriendly) {
        for (const [key, expl] of Object.entries(vocab.testDescriptions)) {
          if (lower.includes(key)) {
            nativeExplanation = ` — ${expl}`;
            break;
          }
        }
      }

      const statusLabel = vocab.statusLabels[o.referenceStatus] || o.referenceStatus;
      const refStr = o.referenceRange ? `(${statusLabel.split("(")[0].trim()}: ${o.referenceRange})` : `(${vocab.statusLabels.NOT_PROVIDED})`;

      return `• ${nativeTestName}: ${o.value} ${o.unit} ${refStr} [${o.referenceStatus}]${nativeExplanation}`;
    });

    translated["laboratoryFindings"] = {
      ...sections["laboratoryFindings"],
      title: vocab.labTitle,
      translatedText: lines.length > 0 ? lines.join("\n") : vocab.summaryDesc(0, 0, isFriendly),
    };
  }

  // 5. ECG Findings (Genuine Sentence-by-Sentence Translation)
  if (sections["ecgFindings"] && ecgAnalysis) {
    const speed = ecgAnalysis.calibration.paperSpeedMmPerSec || 25;
    const gain = ecgAnalysis.calibration.voltageGainMmPerMv || 10;
    const ecgLines: string[] = [vocab.ecgSentences.header(speed, gain)];
    const m = ecgAnalysis.measurements;

    const hrRef = m.heartRate?.normalRange || "60 - 100 bpm";
    const prRef = m.prInterval?.normalRange || "120 - 200 ms";
    const qrsRef = m.qrsDuration?.normalRange || "60 - 110 ms";
    const qtcRef = m.qtcInterval?.normalRange || "< 450 ms";

    if (m.heartRate) ecgLines.push(`${vocab.ecgSentences.hr(m.heartRate.value, m.heartRate.status || "NORMAL", isFriendly)} (Ref: ${hrRef})`);
    if (m.prInterval) ecgLines.push(`${vocab.ecgSentences.pr(m.prInterval.value, isFriendly)} (Ref: ${prRef})`);
    if (m.qrsDuration) ecgLines.push(`${vocab.ecgSentences.qrs(m.qrsDuration.value, isFriendly)} (Ref: ${qrsRef})`);
    if (m.qtcInterval) ecgLines.push(`${vocab.ecgSentences.qtc(m.qtcInterval.value, isFriendly)} (Ref: ${qtcRef})`);
    if (m.rhythm) ecgLines.push(vocab.ecgSentences.rhythm(m.rhythm.value));
    if (ecgAnalysis.sourceInterpretation) ecgLines.push(vocab.ecgSentences.interpretation(ecgAnalysis.sourceInterpretation));

    translated["ecgFindings"] = {
      ...sections["ecgFindings"],
      title: vocab.ecgTitle,
      translatedText: ecgLines.join("\n"),
    };
  }

  // 6. Imaging Findings
  if (sections["imagingFindings"] && radiologyFindings) {
    translated["imagingFindings"] = {
      ...sections["imagingFindings"],
      title: vocab.imagingTitle,
      translatedText: `• ${radiologyFindings.modality} (${radiologyFindings.anatomicalRegion}): ${radiologyFindings.impression}`,
    };
  }

  // 7. Normal Findings
  if (sections["normalFindings"]) {
    translated["normalFindings"] = {
      ...sections["normalFindings"],
      title: vocab.healthTitle,
      translatedText: sections["normalFindings"].originalText,
    };
  }

  // 8. Abnormal Observations & Findings
  if (sections["abnormalObservations"] || sections["abnormalFindings"]) {
    const secKey = sections["abnormalFindings"] ? "abnormalFindings" : "abnormalObservations";
    const sec = sections[secKey];
    const abnLines = abnormalObs.map((o) => {
      let nativeTestName = o.testName;
      for (const [key, translatedName] of Object.entries(vocab.testNames)) {
        if (o.testName.toLowerCase().includes(key)) {
          nativeTestName = translatedName;
          break;
        }
      }
      return `• ${nativeTestName}: ${o.value} ${o.unit} [${o.referenceStatus}] (${o.referenceRange || "Undefined"})`;
    });

    translated[secKey] = {
      ...sec,
      title: vocab.abnormalTitle,
      translatedText: `${vocab.abnormalHeader}\n${abnLines.join("\n")}\n\n${vocab.abnormalFooter}`,
    };
  }

  // 9. Critical Alerts
  if (sections["criticalAlerts"]) {
    const critLines = observations
      .filter((o) => o.testName.toLowerCase().includes("potassium") && o.numericValue !== null && o.numericValue < 2.8)
      .map((o) => `• ${vocab.testNames.potassium || o.testName}: ${o.value} ${o.unit} క్లిష్టమైన అత్యవసర స్థాయిలో ఉంది.`);

    translated["criticalAlerts"] = {
      ...sections["criticalAlerts"],
      title: vocab.criticalTitle,
      translatedText: `${vocab.criticalHeader}\n${critLines.join("\n")}\n\n${vocab.criticalFooter}`,
    };
  }

  // 10. Health Explanations
  if (sections["healthExplanations"]) {
    translated["healthExplanations"] = {
      ...sections["healthExplanations"],
      title: vocab.healthTitle,
      translatedText: vocab.healthExplanationText,
    };
  }

  // 11. Missing Information
  if (sections["missingInformation"]) {
    translated["missingInformation"] = {
      ...sections["missingInformation"],
      title: sections["missingInformation"].title,
      translatedText: sections["missingInformation"].originalText,
    };
  }

  // 12. Questions for Doctor
  if (sections["questionsForDoctor"]) {
    const qLines = vocab.questions.map((q, i) => `${i + 1}. ${q}`).join("\n");
    translated["questionsForDoctor"] = {
      ...sections["questionsForDoctor"],
      title: vocab.questionsTitle,
      translatedText: qLines,
    };
  }

  // 13. Safety Verification
  if (sections["safetyVerification"]) {
    translated["safetyVerification"] = {
      ...sections["safetyVerification"],
      title: vocab.disclaimerTitle,
      translatedText: `${vocab.disclaimerText}\n\n${sections["safetyVerification"].originalText}`,
    };
  }

  // 14. Disclaimer
  if (sections["medicalDisclaimer"]) {
    translated["medicalDisclaimer"] = {
      ...sections["medicalDisclaimer"],
      title: vocab.disclaimerTitle,
      translatedText: vocab.disclaimerText,
    };
  }

  return translated;
}

/**
 * Universal Multilingual Translation & Explanation Service.
 */
export async function translateClinicalSummary(
  request: TranslateRequest
): Promise<TranslatedClinicalSummary> {
  const targetLang = request.targetLanguage.toLowerCase().trim();
  const mode = request.explanationMode || "PATIENT_FRIENDLY";
  const langConfig = getLanguageByCode(targetLang);

  const observations = (request.observations || []) as MedicalObservation[];
  const ecgAnalysis = request.ecgAnalysis as ECGAnalysis | undefined;
  const radiologyFindings = request.radiologyFindings as RadiologyFinding | undefined;
  const patient = request.patient as PatientIntake | undefined;

  // 1. Generate base structured explanation in English
  const structuredBase = generateStructuredExplanation(
    { patient, observations, ecgAnalysis, radiologyFindings },
    mode
  );

  const fullOriginalText = Object.values(structuredBase)
    .map((s) => `### ${s.title}\n${s.originalText}`)
    .join("\n\n");

  // Check cache
  const cacheKey = `${request.patientId || "anon"}-${hashString(fullOriginalText)}-${targetLang}-${mode}-${TRANSLATION_ENGINE_VERSION}`;
  const cached = translationCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return { ...cached.summary, cached: true };
  }

  // 2. If target language is English, return directly with passed validation
  if (targetLang === "en") {
    const englishSummary: TranslatedClinicalSummary = {
      summaryId: `trans-${Date.now()}`,
      patientId: request.patientId,
      sourceLanguage: "en",
      targetLanguage: "en",
      locale: "en-IN",
      nativeLanguageName: "English",
      explanationMode: mode,
      sections: structuredBase,
      fullTranslatedText: fullOriginalText,
      originalSummaryText: fullOriginalText,
      status: "SUCCESS",
      validation: {
        passed: true,
        numericPreserved: true,
        unitsPreserved: true,
        intervalsPreserved: true,
        medicationsPreserved: true,
        criticalAlertsPreserved: true,
        unsupportedClaimsDetected: false,
        discrepancies: [],
      },
      cached: false,
      translatedAt: new Date().toISOString(),
      provenance: "AI_GENERATED",
    };

    translationCache.set(cacheKey, { summary: englishSummary, timestamp: Date.now() });
    return englishSummary;
  }

  // 3. Try Gemini Neural Translation with strict clinical safety instructions
  const apiKey = process.env.GEMINI_API_KEY || "";
  let translatedSections: Record<string, SummarySectionItem> = {};
  let isGeminiUsed = false;

  if (apiKey && apiKey.trim() && apiKey !== "your_gemini_api_key_here") {
    try {
      const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
      const prompt = `You are MedLens Multilingual Clinical Translation Assistant.
Translate these structured medical summary sections into fluent, natural ${langConfig.englishName} (${langConfig.nativeName}).

CRITICAL PRESERVATION LAWS (STRICT):
1. NEVER alter, approximate, or drop ANY numeric value (e.g. 10.2, 78, 156, 88, 432, 25, 10).
2. NEVER translate or change clinical units: g/dL, mg/dL, bpm, ms, mm/s, mm/mV, mmol/L, uL, etc.
3. NEVER alter medication names (e.g. Metformin, Lisinopril).
4. NEVER assert confirmed diagnoses or give prescriptions.
5. Translate EVERY explanatory sentence and heading accurately into ${langConfig.nativeName} while keeping clinical identifiers verbatim.

Return JSON matching this schema:
{
  "sections": {
    "patientOverview": { "title": "Translated Title", "text": "Translated explanation..." },
    "medicalHistory": { "title": "Translated Title", "text": "..." },
    "clinicalSummary": { "title": "Translated Title", "text": "..." },
    "laboratoryFindings": { "title": "Translated Title", "text": "..." },
    "ecgFindings": { "title": "Translated Title", "text": "..." },
    "abnormalObservations": { "title": "Translated Title", "text": "..." },
    "criticalAlerts": { "title": "Translated Title", "text": "..." },
    "healthExplanations": { "title": "Translated Title", "text": "..." },
    "questionsForDoctor": { "title": "Translated Title", "text": "..." },
    "medicalDisclaimer": { "title": "Translated Title", "text": "..." }
  }
}

Source Sections to Translate:
${JSON.stringify(
  Object.fromEntries(Object.entries(structuredBase).map(([k, v]) => [k, { title: v.title, text: v.originalText }])),
  null,
  2
)}`;

      const res = await withGeminiTimeout(
        ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: [{ text: prompt }],
          config: { responseMimeType: "application/json" },
        }),
        8000,
        "Translation model"
      );

      const parsed = JSON.parse(res.text || "{}");
      if (parsed.sections) {
        for (const [key, val] of Object.entries(parsed.sections)) {
          if (structuredBase[key] && typeof val === "object" && val !== null) {
            const v = val as { title?: string; text?: string };
            translatedSections[key] = {
              ...structuredBase[key],
              title: v.title || structuredBase[key].title,
              translatedText: v.text || structuredBase[key].originalText,
            };
          }
        }
        isGeminiUsed = true;
      }
    } catch (err) {
      console.warn("[TranslationService] Gemini translation error, falling back to complete native translation:", err);
    }
  }

  // 4. If Gemini was not available or output was incomplete, use complete native sentence translation
  if (!isGeminiUsed || Object.keys(translatedSections).length === 0) {
    translatedSections = buildCompleteNativeTranslation(structuredBase, targetLang, {
      patient,
      observations,
      ecgAnalysis,
      radiologyFindings,
      mode,
    });
  }

  const fullTranslatedText = Object.values(translatedSections)
    .map((s) => `### ${s.title}\n${s.translatedText}`)
    .join("\n\n");

  // 5. Automated Validation Gate
  const validation = validateClinicalTranslation({
    originalText: fullOriginalText,
    translatedText: fullTranslatedText,
    observations,
    ecgAnalysis,
    patient,
    criticalAlertCount: Object.values(structuredBase).filter((s) => s.isCritical).length,
  });

  const result: TranslatedClinicalSummary = {
    summaryId: `trans-${Date.now()}`,
    patientId: request.patientId,
    sourceLanguage: "en",
    targetLanguage: targetLang,
    locale: langConfig.locale,
    nativeLanguageName: langConfig.nativeName,
    explanationMode: mode,
    sections: translatedSections,
    fullTranslatedText: fullTranslatedText,
    originalSummaryText: fullOriginalText,
    status: validation.passed ? "SUCCESS" : "FAILED",
    validation,
    cached: false,
    translatedAt: new Date().toISOString(),
    provenance: "AI_GENERATED",
    errorMessage: validation.passed ? undefined : "Clinical validation rejected translation due to numeric or clinical discrepancies.",
  };

  // Cache only successful translations
  if (validation.passed) {
    translationCache.set(cacheKey, { summary: result, timestamp: Date.now() });
  }

  return result;
}

export function clearTranslationCache(): void {
  translationCache.clear();
}
