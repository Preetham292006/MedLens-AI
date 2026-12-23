import { MedicalDocument } from "./types";
import { computeContentHash } from "./chunker";

interface RawDocInput {
  id: string;
  title: string;
  sourceOrganization: "WHO" | "CDC" | "MedlinePlus (NIH)" | "NHS" | "ICMR" | "Mayo Clinic / Labcorp";
  sourceUrl: string;
  publicationDate: string;
  version: string;
  category: MedicalDocument["category"];
  content: string;
}

const RAW_MEDICAL_DOCUMENTS: RawDocInput[] = [
  // 1. Anatomy & Physiology
  {
    id: "doc_anat_cardiovascular",
    title: "Anatomy and Physiology of the Human Cardiovascular System",
    sourceOrganization: "MedlinePlus (NIH)",
    sourceUrl: "https://medlineplus.gov/ency/anatomyvideos/000023.htm",
    publicationDate: "2024-05-15",
    version: "1.2",
    category: "Anatomy & Physiology",
    content: `## Structure of the Human Heart and Circulatory Dynamics
The human heart is a four-chambered muscular organ located in the middle mediastinum. The right atrium receives deoxygenated systemic venous return via the superior and inferior vena cava. Blood passes through the tricuspid valve into the right ventricle, which pumps it via the pulmonary trunk through the pulmonary semilunar valve into the pulmonary arterial tree for alveolar gas exchange.

Oxygenated blood returns to the left atrium through four pulmonary veins. It flows through the bicuspid (mitral) valve into the left ventricle. The left ventricle, having substantially thicker myocardium than the right ventricle due to the high systemic peripheral resistance, pumps oxygen-rich blood through the aortic valve into the ascending aorta.

## Cardiac Conduction System
The electrical synchrony of cardiac contraction is driven by intrinsic pacemaker cells:
1. **Sinoatrial (SA) Node:** Located near the junction of the superior vena cava and right atrium; serves as the primary cardiac pacemaker at 60–100 beats per minute.
2. **Atrioventricular (AV) Node:** Delays impulse transmission by approximately 0.09 to 0.12 seconds to ensure complete ventricular diastolic filling.
3. **Bundle of His and Purkinje Fibers:** Rapidly conduct the action potential across the interventricular septum to ventricular myocytes, triggering synchronized mechanical systole from apex to base.`
  },
  {
    id: "doc_anat_renal",
    title: "Renal Anatomy, Glomerular Filtration, and Fluid Homeostasis",
    sourceOrganization: "NHS",
    sourceUrl: "https://www.nhs.uk/conditions/kidney-disease/",
    publicationDate: "2024-04-10",
    version: "1.1",
    category: "Anatomy & Physiology",
    content: `## Nephron Architecture and Renal Filtration
The functional unit of each human kidney is the nephron, numbering approximately one million per kidney. The nephron consists of the renal corpuscle (Bowman's capsule enclosing the glomerulus) and the renal tubule (proximal convoluted tubule, loop of Henle, distal convoluted tubule, and collecting duct).

Glomerular filtration occurs across the endothelial-capsular membrane, filtering water, electrolytes, glucose, amino acids, and small solutes while retaining red blood cells, white blood cells, and large serum proteins such as albumin.

## Glomerular Filtration Rate (GFR) and Waste Excretion
Normal Glomerular Filtration Rate (eGFR) in healthy adults is typically greater than 90 mL/min/1.73m². The kidneys clear metabolic nitrogenous end-products including urea (derived from protein catabolism) and creatinine (derived from muscle creatine turnover). Impairment in renal microvasculature or nephron mass leads to an accumulation of serum creatinine and blood urea nitrogen (BUN).`
  },

  // 2. Common Diseases & Conditions
  {
    id: "doc_dis_diabetes",
    title: "Clinical Overview of Type 2 Diabetes Mellitus and Glycemic Control",
    sourceOrganization: "CDC",
    sourceUrl: "https://www.cdc.gov/diabetes/basics/type2.html",
    publicationDate: "2024-06-01",
    version: "2.0",
    category: "Common Diseases",
    content: `## Etiology and Pathophysiology of Type 2 Diabetes
Type 2 diabetes mellitus is a chronic metabolic disorder characterized by peripheral insulin resistance paired with progressive progressive loss of adequate beta-cell insulin secretion from pancreatic islets. As target cells in skeletal muscle, adipose tissue, and hepatic tissue fail to respond adequately to circulating insulin, cellular glucose uptake diminishes and hepatic gluconeogenesis remains unsuppressed, driving chronic hyperglycemia.

## Diagnostic Criteria and Lab Biomarkers
According to standard clinical guidelines:
- **Fasting Plasma Glucose (FPG):** Normal: < 100 mg/dL (5.6 mmol/L); Impaired fasting glucose (Prediabetes): 100–125 mg/dL; Diabetes: ≥ 126 mg/dL (7.0 mmol/L) on two separate occasions.
- **Hemoglobin A1c (HbA1c):** Reflects average plasma glucose over the preceding 8 to 12 weeks (erythrocyte lifespan). Normal: < 5.7%; Prediabetes: 5.7% to 6.4%; Diabetes: ≥ 6.5%.
- **Random Plasma Glucose:** ≥ 200 mg/dL accompanied by classic hyperglycemic symptoms (polyuria, polydipsia, unexplained weight loss).`
  },
  {
    id: "doc_dis_hypertension",
    title: "Hypertension Classification, Pathophysiology, and Cardiovascular Risk",
    sourceOrganization: "WHO",
    sourceUrl: "https://www.who.int/news-room/fact-sheets/detail/hypertension",
    publicationDate: "2023-09-19",
    version: "2.1",
    category: "Common Diseases",
    content: `## Definition and Staging of High Blood Pressure
Hypertension is defined as chronically elevated pressure in systemic arterial vessels. Because arterial pressure fluctuates with physical exertion, stress, and circadian rhythm, clinical diagnosis requires multiple standardized resting measurements across distinct visits.

Standard adult staging guidelines:
- **Normal Blood Pressure:** Systolic < 120 mmHg and Diastolic < 80 mmHg.
- **Elevated Blood Pressure:** Systolic 120–129 mmHg and Diastolic < 80 mmHg.
- **Stage 1 Hypertension:** Systolic 130–139 mmHg or Diastolic 80–89 mmHg.
- **Stage 2 Hypertension:** Systolic ≥ 140 mmHg or Diastolic ≥ 90 mmHg.
- **Hypertensive Crisis:** Systolic > 180 mmHg and/or Diastolic > 120 mmHg requiring prompt medical assessment.

## End-Organ Target Complications
Uncontrolled arterial hypertension accelerates atherosclerosis, enhances left ventricular afterload causing compensatory left ventricular hypertrophy, and contributes to coronary artery disease, ischemic or hemorrhagic stroke, hypertensive nephropathy, and hypertensive retinopathy.`
  },
  {
    id: "doc_dis_anemia",
    title: "Anemia Pathophysiology: Iron Deficiency, Megaloblastic and Hemolytic Subtypes",
    sourceOrganization: "NHS",
    sourceUrl: "https://www.nhs.uk/conditions/iron-deficiency-anaemia/",
    publicationDate: "2023-11-20",
    version: "1.3",
    category: "Common Diseases",
    content: `## Pathophysiology of Anemia
Anemia is defined as a reduction in circulating red blood cell (erythrocyte) mass or total hemoglobin concentration below physiological thresholds for age and sex (typically Hemoglobin < 13.0 g/dL in adult men and < 12.0 g/dL in non-pregnant adult women). This diminishes the oxygen-carrying capacity of blood, resulting in tissue hypoxia, fatigue, exertional dyspnea, pallor, and lightheadedness.

## Morphologic Classification via Mean Corpuscular Volume (MCV)
1. **Microcytic Anemia (MCV < 80 fL):** Most frequently caused by Iron Deficiency Anemia (IDA), Thalassemia trait, or Anemia of Chronic Disease. In IDA, serum ferritin (< 30 ng/mL) confirms depleted reticuloendothelial iron stores.
2. **Normocytic Anemia (MCV 80–100 fL):** Associated with acute hemorrhage, early iron deficiency, anemia of chronic renal failure, or bone marrow hypoplasia.
3. **Macrocytic Anemia (MCV > 100 fL):** Subdivided into megaloblastic (Vitamin B12 or Folate deficiency impairing nuclear DNA synthesis) and non-megaloblastic (alcohol use disorder, hepatic dysfunction, reticulocytosis).`
  },

  // 3. Blood Tests & Lab Terminology
  {
    id: "doc_lab_cbc_cmp",
    title: "Laboratory Interpretation of Complete Blood Count (CBC) and Metabolic Panels (CMP)",
    sourceOrganization: "MedlinePlus (NIH)",
    sourceUrl: "https://medlineplus.gov/lab-tests/complete-blood-count/",
    publicationDate: "2024-03-12",
    version: "2.3",
    category: "CBC, CMP & Urinalysis",
    content: `## Complete Blood Count (CBC) Components
A Complete Blood Count provides quantitative and morphologic analysis of the cellular constituents of peripheral blood:
- **Red Blood Cells (RBC):** Oxygen delivery vehicles. Adult reference range approximately 4.3–5.9 x10^6/uL (males) and 3.8–5.2 x10^6/uL (females).
- **Hemoglobin (Hb/HGB):** Iron-containing metalloprotein. Typical range: 13.5–17.5 g/dL (males), 12.0–15.5 g/dL (females).
- **Hematocrit (Hct):** Percentage of total blood volume occupied by erythrocytes. Typical range: 38.8%–50.0% (males), 34.9%–44.5% (females).
- **White Blood Cell Count (WBC):** Immune surveillance cells. Normal range: 4.5–11.0 x10^3/uL. Leukocytosis (> 11.0) suggests infection or inflammatory response; leukopenia (< 4.5) indicates bone marrow suppression or viral infection.
- **Platelet Count (PLT):** Primary hemostatic plugs. Normal range: 150–450 x10^3/uL. Thrombocytopenia (< 150) increases mucosal bleeding risk.

## Comprehensive Metabolic Panel (CMP) Components
The CMP evaluates electrolyte balance, renal filtration, and hepatic integrity:
- **Sodium (Na):** 135–145 mmol/L (extracellular osmolality).
- **Potassium (K):** 3.5–5.0 mmol/L (cardiac resting membrane potential). Critical panic thresholds: < 2.8 mmol/L or > 6.0 mmol/L.
- **Blood Urea Nitrogen (BUN):** 7–20 mg/dL.
- **Serum Creatinine:** 0.7–1.3 mg/dL (males), 0.5–1.1 mg/dL (females).
- **Bilirubin, ALT, AST, Alkaline Phosphatase:** Biomarkers of hepatocellular injury and biliary patency.`
  },
  {
    id: "doc_lab_urinalysis",
    title: "Clinical Urinalysis Interpretation: Physical, Chemical, and Microscopic Parameters",
    sourceOrganization: "CDC",
    sourceUrl: "https://www.cdc.gov/urinary-tract-infection/about/index.html",
    publicationDate: "2023-10-04",
    version: "1.2",
    category: "CBC, CMP & Urinalysis",
    content: `## Routine Urinalysis Methodology
Urinalysis is a fundamental diagnostic screening tool consisting of macroscopic visual inspection, biochemical reagent dipstick analysis, and sediment microscopy.

## Dipstick Parameters and Clinical Correlations
- **Specific Gravity:** Measures renal concentrating capability, normally 1.005 to 1.030.
- **pH:** Typically 4.5 to 8.0, influenced by systemic acid-base status and diet.
- **Protein (Proteinuria):** Healthy urine contains < 150 mg/day of total protein (negative or trace dipstick). Persistent proteinuria indicates glomerular barrier disruption.
- **Glucose (Glucosuria):** Typically absent. Appears when blood glucose exceeds the renal tubular threshold (approximately 180 mg/dL).
- **Leukocyte Esterase & Nitrites:** Leukocyte esterase indicates pyuria (neutrophils). Nitrites result from bacterial reduction of dietary nitrates (e.g., Gram-negative coliforms like E. coli). Together, positive findings strongly suggest urinary tract infection.`
  },

  // 4. Heart Health & ECG Terminology
  {
    id: "doc_cardio_ecg",
    title: "Electrocardiogram (ECG/EKG) Waveforms, Intervals, and Cardiac Biomarkers",
    sourceOrganization: "NHS",
    sourceUrl: "https://www.nhs.uk/conditions/electrocardiogram/",
    publicationDate: "2024-02-18",
    version: "1.4",
    category: "Cardiovascular & ECG",
    content: `## Standard 12-Lead Electrocardiogram Interpretation
An electrocardiogram records surface electrical potentials generated by cardiac muscle depolarization and repolarization.

Waveforms and interval significance:
- **P Wave:** Represents atrial depolarization originating from the SA node. Normal duration is < 0.12 seconds.
- **PR Interval:** Measured from P wave onset to QRS onset. Reflects AV nodal conduction delay. Normal duration is 0.12 to 0.20 seconds (3–5 small squares). PR > 0.20s indicates first-degree AV block.
- **QRS Complex:** Represents ventricular depolarization. Normal duration is < 0.12 seconds. Widened QRS (> 0.12s) indicates bundle branch block or ventricular origin.
- **ST Segment:** Represents the plateau phase of ventricular repolarization. ST elevation or depression indicates myocardial ischemia or acute myocardial injury.
- **T Wave:** Represents ventricular repolarization. Peaked T waves can indicate hyperkalemia; inverted T waves can indicate ischemia or ventricular strain.

## Cardiac Biomarkers
- **Cardiac Troponin I / T:** Highly sensitive and specific markers of myocardial cell necrosis. Elevated within 3–4 hours post-infarction.
- **B-Type Natriuretic Peptide (BNP / NT-proBNP):** Released by ventricular myocardium in response to increased wall stress; primary biomarker for diagnosing congestive heart failure.`
  },

  // 5. Nutrition & Deficiencies
  {
    id: "doc_nutri_deficiencies",
    title: "Nutritional Deficiencies: Vitamin D, Vitamin B12, Iron, and Trace Minerals",
    sourceOrganization: "WHO",
    sourceUrl: "https://www.who.int/health-topics/micronutrients",
    publicationDate: "2023-08-30",
    version: "1.5",
    category: "Nutrition & Deficiencies",
    content: `## Micronutrient Roles and Clinical Manifestations of Deficiency
Micronutrients are dietary vitamins and minerals required by the human body in minute quantities to catalyze physiological processes:

1. **Vitamin D (25-Hydroxyvitamin D):**
   - Essential for calcium absorption, bone mineralization, and immune modulation.
   - Clinical Levels: Deficient: < 20 ng/mL (< 50 nmol/L); Insufficient: 20–29 ng/mL; Sufficient: 30–100 ng/mL.
   - Chronic severe deficiency leads to rickets in children and osteomalacia/osteopenia in adults.

2. **Vitamin B12 (Cobalamin):**
   - Essential co-factor for DNA synthesis and myelin sheath maintenance.
   - Serum Reference Range: 200–900 pg/mL. Levels < 200 pg/mL can cause macrocytic anemia, peripheral neuropathy, and subacute combined degeneration of the spinal cord.

3. **Iron Balance:**
   - Essential core of heme in hemoglobin and myoglobin. Iron deficiency is the most common nutritional deficiency worldwide, resulting in microcytic hypochromic red cells.`
  },

  // 6. Preventive Healthcare
  {
    id: "doc_prev_healthcare",
    title: "Adult Preventive Health Guidelines, Immunizations, and Cancer Screening",
    sourceOrganization: "CDC",
    sourceUrl: "https://www.cdc.gov/prevention/index.html",
    publicationDate: "2024-01-15",
    version: "2.2",
    category: "Preventive Healthcare",
    content: `## Evidence-Based Preventive Health Screenings for Adults
Preventive medicine reduces morbidity and premature mortality through early detection of asymptomatic disease states:

1. **Cardiovascular Risk and Lipid Profiling:**
   - Fasting or non-fasting lipid profile every 4 to 6 years in healthy adults aged 20+, assessing total cholesterol, LDL-C, HDL-C, and triglycerides.
2. **Colorectal Cancer Screening:**
   - Recommended for average-risk adults beginning at age 45 through age 75 via colonoscopy (every 10 years), annual fecal immunochemical test (FIT), or stool DNA-FIT test.
3. **Cervical Cancer Screening:**
   - Cervical cytology (Pap smear) every 3 years for women aged 21 to 29; cytology alone every 3 years or high-risk HPV cotesting every 5 years for women aged 30 to 65.
4. **Blood Pressure Screening:**
   - Annual screening for adults aged 18 and older with normal blood pressure; semi-annual for those with elevated baseline readings.`
  },

  // 7. Healthy Lifestyle & Wellness
  {
    id: "doc_lifestyle_wellness",
    title: "Healthy Lifestyle Guidelines: Nutrition, Aerobic Exercise, Sleep, and Cardiovascular Wellness",
    sourceOrganization: "WHO",
    sourceUrl: "https://www.who.int/initiatives/behealthy",
    publicationDate: "2024-03-01",
    version: "2.0",
    category: "Preventive Healthcare",
    content: `## Principles of a Healthy Lifestyle and Preventive Health
Maintaining optimal cardiovascular, metabolic, and mental health requires evidence-based daily lifestyle practices:

1. **Physical Activity & Exercise:**
   - Adults should engage in at least 150 to 300 minutes of moderate-intensity aerobic physical activity per week, or 75 to 150 minutes of vigorous-intensity aerobic exercise.
   - Muscle-strengthening activities involving all major muscle groups should be conducted on 2 or more days per week.
   - Regular physical exercise reduces arterial blood pressure, improves insulin sensitivity, and elevates protective HDL cholesterol.

2. **Dietary Nutrition & Balance:**
   - Eat a balanced, nutrient-dense diet emphasizing vegetables, fresh fruits, legumes, whole grains, nuts, and lean proteins.
   - Limit free sugars to less than 10% of total caloric intake.
   - Limit dietary sodium (salt) intake to less than 2,000 mg (approximately 5 grams of salt) daily to prevent hypertension.
   - Replace saturated fats and trans-fats with unsaturated plant fats such as olive oil.

3. **Sleep Quality & Circadian Rhythm:**
   - Adults need 7 to 9 hours of quality, restorative sleep each night. Chronic sleep restriction correlates with hypertension, weight gain, and insulin resistance.

4. **Hydration & Stress Regulation:**
   - Maintain adequate daily water hydration and practice evidence-based stress-reduction techniques such as mindfulness or diaphragmatic breathing.`
  },

  // 8. Low Platelet Count (Thrombocytopenia)
  {
    id: "doc_dis_thrombocytopenia",
    title: "Etiology, Mechanisms, and Clinical Evaluation of Low Platelet Count (Thrombocytopenia)",
    sourceOrganization: "MedlinePlus (NIH)",
    sourceUrl: "https://medlineplus.gov/ency/article/000566.htm",
    publicationDate: "2024-02-10",
    version: "1.2",
    category: "Common Diseases",
    content: `## Causes and Pathophysiology of Low Platelet Count
Thrombocytopenia refers to a circulating platelet count below the standard laboratory reference threshold of 150,000 /uL (150 x10^3/uL). Platelets are primary components of the blood clotting cascade that form physical plugs to prevent hemorrhaging.

### Primary Underlying Causes of Low Platelet Count:
1. **Decreased Bone Marrow Production:** Viral infections (such as Epstein-Barr, hepatitis, HIV), nutritional deficiencies (severe Vitamin B12 or folate deficiency), aplastic anemia, or chemotherapy.
2. **Increased Platelet Destruction:** Immune thrombocytopenic purpura (ITP), drug-induced immune destruction, autoantibodies, or systemic lupus erythematosus.
3. **Splenic Sequestration:** An enlarged spleen (splenomegaly) trapping an abnormally high percentage of circulating platelets.
4. **Dilutional Effects or Consumption:** Acute blood loss with massive fluid resuscitation, or disseminated intravascular coagulation (DIC).

### Clinical Considerations:
Patients with mild thrombocytopenia (100,000 to 140,000 /uL) are often completely asymptomatic. Counts below 50,000 /uL increase risk of bruising (purpura, petechiae) and prolonged bleeding. Severe thrombocytopenia (< 20,000 /uL) represents a critical clinical alert requiring urgent medical evaluation.`
  },

  // 9. Clinical Terminology & General Health Education
  {
    id: "doc_term_clinical",
    title: "Standard Medical Abbreviations, Diagnostic Acronyms, and Patient Education",
    sourceOrganization: "ICMR",
    sourceUrl: "https://www.icmr.gov.in/",
    publicationDate: "2023-12-05",
    version: "1.1",
    category: "Clinical Terminology",
    content: `## Common Medical Abbreviations and Diagnostic Metrics
Standardized medical abbreviations utilized across clinical laboratories and inpatient charts:
- **ALT / SGPT:** Alanine Aminotransferase. Hepatic intracellular enzyme; elevated in liver parenchymal damage.
- **AST / SGOT:** Aspartate Aminotransferase. Present in liver, cardiac, and skeletal muscle tissue.
- **BUN:** Blood Urea Nitrogen. Metric of protein breakdown and renal excretion.
- **CRP:** C-Reactive Protein. Acute-phase reactant synthesized by the liver during systemic inflammation.
- **eGFR:** Estimated Glomerular Filtration Rate. Calculated index of kidney function based on serum creatinine, age, and biological sex.
- **HbA1c:** Glycated Hemoglobin. Indicates chronic mean blood glucose over 90 days.
- **HDL / LDL:** High-Density Lipoprotein (cardioprotective) and Low-Density Lipoprotein (atherogenic).
- **TSH:** Thyroid-Stimulating Hormone. Pituitary messenger regulating thyroid thyroxine (T4) release.`
  }
];

export const CURATED_MEDICAL_KNOWLEDGE_BASE: MedicalDocument[] = RAW_MEDICAL_DOCUMENTS.map((doc) => ({
  ...doc,
  ingestionDate: new Date().toISOString(),
  contentHash: computeContentHash(doc.content),
}));
