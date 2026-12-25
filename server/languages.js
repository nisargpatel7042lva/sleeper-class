// Speaker ids come from the Bulbul v4 Flash catalogue.
// The TTE gets a different voice from the passengers wherever the language has one to spare.
export const LANGUAGES = {
  'hi-IN': { name: 'Hindi', native: 'हिन्दी', male: 'kabir_hi_conversational', female: 'kavya_hi_conversational', tte: 'ashok_hi_character' },
  'gu-IN': { name: 'Gujarati', native: 'ગુજરાતી', male: 'bhavik_gu_conversation', female: 'pooja_gu_conversational', tte: 'bhavik_gu_conversation' },
  'ta-IN': { name: 'Tamil', native: 'தமிழ்', male: 'vijay_ta_narration', female: 'nila_ta_customer', tte: 'aravind_ta_suspense' },
  'bn-IN': { name: 'Bengali', native: 'বাংলা', male: 'arnab_bn_conversation', female: 'roopa_bn_conversational', tte: 'bimal_bn_suspense' },
  'mr-IN': { name: 'Marathi', native: 'मराठी', male: 'nilesh_mr_conversation', female: 'ishita_mr_conversational', tte: 'mukul_mr_stories' },
  'te-IN': { name: 'Telugu', native: 'తెలుగు', male: 'charan_te_companion', female: 'kavitha_te_conversation', tte: 'chiranjeevi_te_stories' },
  'kn-IN': { name: 'Kannada', native: 'ಕನ್ನಡ', male: 'chetan_kn_conversation', female: 'chaitra_kn_conversation', tte: 'manjunath_kn_ivr' },
  'ml-IN': { name: 'Malayalam', native: 'മലയാളം', male: 'midhun_ml_companion', female: 'anagha_ml_companion', tte: 'sreejith_ml_customer' },
  'pa-IN': { name: 'Punjabi', native: 'ਪੰਜਾਬੀ', male: 'anand_pa_conversation', female: 'harpreet_pa_narration', tte: 'jaspal_pa_banking' },
  'od-IN': { name: 'Odia', native: 'ଓଡ଼ିଆ', male: 'niranjan_or_companion', female: 'rashmita_or_companion', tte: 'debasish_or_narration' },
  'en-IN': { name: 'English', native: 'English', male: 'dev_en_conversational', female: 'roopa_en_conversational', tte: 'deven_en_conversation' },
};
